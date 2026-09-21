/**
 * GET|POST /api/webhooks/whatsapp
 *
 * Canonical Meta WhatsApp Cloud API webhook endpoint (v25.0).
 *
 * ─── Register this URL in Meta App Dashboard ──────────────────────────────
 *   App Dashboard → WhatsApp → Configuration → Webhook
 *   Callback URL  : https://<your-domain>/api/webhooks/whatsapp
 *   Verify Token  : <value of WHATSAPP_VERIFY_TOKEN env secret>
 *   Subscribed fields: messages
 * ──────────────────────────────────────────────────────────────────────────
 *
 * GET  — Meta verification handshake (hub.challenge echo)
 * POST — Inbound messages + delivery/read status updates
 *
 * Features:
 *   ✓ HMAC-SHA256 signature verification (X-Hub-Signature-256)
 *   ✓ Responds 200 immediately; all processing is non-blocking
 *   ✓ Saves every inbound message to Firestore CRM (wa_conversations/messages)
 *   ✓ Upserts contact record in whatsapp_contacts
 *   ✓ Detects STOP / UNSUBSCRIBE → auto opt-out + confirmation reply
 *   ✓ Sends read receipts back to sender for every inbound message
 *   ✓ Real-time socket events for new messages AND all status ticks
 *     (wa:message:new, wa:message:status → delivered ✓✓, read 🔵)
 *   ✓ Updates delivery status in both whatsapp_messages and CRM thread
 *   ✓ Handles: text, image, audio, document, video, sticker, location,
 *              reaction, interactive (button/list reply), unsupported
 *
 * Env vars:
 *   WHATSAPP_APP_SECRET | META_APP_SECRET        — HMAC signature key
 *   WHATSAPP_VERIFY_TOKEN | WEBHOOK_VERIFY_TOKEN — GET handshake token
 *   WHATSAPP_SYSTEM_USER_TOKEN | WHATSAPP_TOKEN  — read receipts + opt-out reply
 *   WHATSAPP_PHONE_NUMBER_ID | PHONE_NUMBER_ID   — read receipts
 */

import { NextRequest, NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { saveIncomingMessage, updateMessageStatus as crmUpdateStatus, type MessageType } from '@/lib/whatsapp-crm';
import { markAsRead, updateMessageStatus as waUpdateStatus, sendTextMessage } from '@/lib/whatsapp/sendMessage';
import { optOut, isOptOutMessage, upsertContact } from '@/lib/whatsapp/contacts';
import type { WebhookPayload, WebhookMessage, WebhookStatus } from '@/lib/whatsapp/types';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ─── Env helpers ──────────────────────────────────────────────────────────────

const appSecret = (): string =>
  process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET || '';

const verifyToken = (): string =>
  process.env.WHATSAPP_VERIFY_TOKEN || process.env.WEBHOOK_VERIFY_TOKEN || '';

const isDev = (): boolean => process.env.NODE_ENV !== 'production';

// ─── GET — Webhook verification handshake ─────────────────────────────────────

export function GET(req: NextRequest): NextResponse {
  const url      = new URL(req.url);
  const mode      = url.searchParams.get('hub.mode');
  const token     = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token && token === verifyToken()) {
    logger.info('[WA Webhook] Meta verification handshake succeeded');
    return new NextResponse(challenge ?? '', { status: 200 });
  }

  logger.warn('[WA Webhook] Verification handshake failed — token mismatch or wrong mode', {
    extra: { mode, tokenPresent: Boolean(token) },
  });
  return new NextResponse('Forbidden', { status: 403 });
}

// ─── POST — Inbound message processing ───────────────────────────────────────

export async function POST(req: NextRequest): Promise<NextResponse> {
  // 1. Read raw body (required for HMAC verification)
  const raw = await req.text();

  // 2. Validate Meta HMAC-SHA256 signature
  const sig = req.headers.get('x-hub-signature-256');
  if (!verifySignature(raw, sig)) {
    logger.warn('[WA Webhook] Invalid or missing X-Hub-Signature-256');
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 });
  }

  // 3. Respond 200 immediately — Meta requires < 20 s response time.
  //    All heavy work runs in the background.
  void processPayload(raw).catch(err => {
    logger.error('[WA Webhook] Background processing error', {
      extra: { error: err instanceof Error ? err.message : String(err) },
    });
  });

  return NextResponse.json({ received: true });
}

// ─── HMAC-SHA256 verification ─────────────────────────────────────────────────

function verifySignature(raw: string, sig: string | null): boolean {
  const secret = appSecret();

  // In development without a secret configured: soft-pass with a warning.
  if (!secret) {
    if (!isDev()) {
      logger.warn('[WA Webhook] WHATSAPP_APP_SECRET not set in production — rejecting');
      return false;
    }
    logger.warn('[WA Webhook] WHATSAPP_APP_SECRET not set — soft-pass (development only)');
    return true;
  }

  // No signature header in production → reject.
  if (!sig) return isDev();

  try {
    const expected = createHmac('sha256', secret).update(raw).digest('hex');
    const received = sig.startsWith('sha256=') ? sig.slice(7) : sig;
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(received, 'hex');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

// ─── Payload processor ────────────────────────────────────────────────────────

async function processPayload(raw: string): Promise<void> {
  let payload: WebhookPayload;
  try {
    payload = JSON.parse(raw);
  } catch {
    logger.warn('[WA Webhook] Failed to parse JSON body');
    return;
  }

  // Only handle WhatsApp Business Account events.
  if (payload.object !== 'whatsapp_business_account') return;

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      // Only process `messages` field changes.
      if (change.field !== 'messages') continue;

      const value = change.value;
      if (!value) continue;

      const contacts = value.contacts ?? [];

      // Process inbound messages (customer → us)
      for (const msg of value.messages ?? []) {
        await processMessage(msg, contacts).catch(err => {
          logger.warn('[WA Webhook] Message processing failed', {
            extra: { wamid: msg.id, error: String(err) },
          });
        });
      }

      // Process delivery/read status updates (us → customer delivery receipts)
      for (const status of value.statuses ?? []) {
        await processStatus(status).catch(err => {
          logger.warn('[WA Webhook] Status processing failed', {
            extra: { wamid: status.id, error: String(err) },
          });
        });
      }
    }
  }
}

// ─── Inbound message handler ──────────────────────────────────────────────────

async function processMessage(msg: WebhookMessage, contacts: any[]): Promise<void> {
  const from: string        = msg.from;                               // customer wa_id
  const wamid: string       = msg.id;
  const timestamp: string   = msg.timestamp;
  const contact             = contacts.find(c => c.wa_id === from);
  const contactName: string | null = contact?.profile?.name ?? null;

  // ── Classify message type and extract content ──────────────────────────────
  let type: MessageType     = 'unknown';
  let text: string | null   = null;
  let mediaId: string | null = null;

  switch (msg.type) {
    case 'text':
      type    = 'text';
      text    = msg.text?.body ?? null;
      break;
    case 'image':
      type    = 'image';
      mediaId = msg.image?.id ?? null;
      text    = msg.image?.caption ?? null;
      break;
    case 'audio':
    case 'voice':
      type    = 'audio';
      mediaId = (msg as any).audio?.id ?? (msg as any).voice?.id ?? null;
      break;
    case 'document':
      type    = 'document';
      mediaId = msg.document?.id ?? null;
      text    = msg.document?.filename ?? null;
      break;
    case 'video':
      type    = 'video';
      mediaId = msg.video?.id ?? null;
      text    = msg.video?.caption ?? null;
      break;
    case 'sticker':
      type    = 'image';  // render stickers as image type in CRM
      mediaId = (msg as any).sticker?.id ?? null;
      text    = '🎭 Sticker';
      break;
    case 'location':
      type    = 'unknown';
      text    = `📍 Location: ${msg.location?.latitude}, ${msg.location?.longitude}${msg.location?.name ? ` (${msg.location.name})` : ''}`;
      break;
    case 'reaction':
      // Reactions don't open new messages — skip persisting to CRM
      logger.info('[WA Webhook] Reaction received — no CRM persist', {
        extra: { from, wamid, emoji: (msg as any).reaction?.emoji },
      });
      return;
    case 'interactive':
      type    = 'interactive';
      text    = msg.interactive?.button_reply?.title
             ?? msg.interactive?.list_reply?.title
             ?? null;
      break;
    default:
      type    = 'unknown';
      break;
  }

  // ── Upsert contact record ──────────────────────────────────────────────────
  upsertContact({
    phoneNumber: from,
    displayName: contactName ?? undefined,
  }).catch(() => {});

  // ── Opt-out detection ──────────────────────────────────────────────────────
  if (type === 'text' && text && isOptOutMessage(text)) {
    await optOut(from);
    sendTextMessage({
      to: from,
      body: 'You have been unsubscribed from EataLyft WhatsApp notifications. Reply START to re-subscribe at any time.',
      sentByAdmin: false,
    }).catch(() => {});
    logger.info('[WA Webhook] Opt-out processed', { extra: { from } });
    return;
  }

  // ── Persist to Firestore CRM ───────────────────────────────────────────────
  // Writes to wa_conversations/{wa_id} + wa_conversations/{wa_id}/messages/{wamid}
  // and emits wa:message:new via Socket.IO to the admin CRM inbox.
  await saveIncomingMessage({
    wa_id:        from,
    wam_id:       wamid,
    type,
    text,
    media_id:     mediaId,
    timestamp,
    contact_name: contactName,
  }).catch(err => {
    logger.warn('[WA Webhook] CRM persist failed', {
      extra: { from, wamid, error: String(err) },
    });
  });

  // ── Send read receipt back to the customer ─────────────────────────────────
  markAsRead(wamid).catch(() => {});

  logger.info('[WA Webhook] Inbound message processed', {
    extra: { from, wamid, type },
  });
}

// ─── Delivery/read status handler ─────────────────────────────────────────────

async function processStatus(status: WebhookStatus): Promise<void> {
  const wamid: string  = status.id;
  const wa_id: string  = status.recipient_id;    // customer phone = conversation ID
  const s              = status.status;           // sent | delivered | read | failed
  const errorEntry     = status.errors?.[0];
  const errorPayload   = errorEntry
    ? { code: String(errorEntry.code), message: errorEntry.title ?? (errorEntry as any).message }
    : undefined;

  // 1. Update whatsapp_messages collection (audit log)
  await waUpdateStatus(wamid, s, errorPayload).catch(() => {});

  // 1b. OTP delivery ticks (Phase: WhatsApp OTP signup). Idempotent: the
  // update is a blind set, and redeliveries short-circuit on the Redis key.
  if (s === 'sent' || s === 'delivered' || s === 'read' || s === 'failed') {
    try {
      const { safeGetJSON, safeSetJSON } = await import('@/lib/redis/helpers');
      const seen = await safeGetJSON<string>(`wa:otpstatus:${wamid}:${s}`);
      if (!seen) {
        const { updateDelivery } = await import('@/lib/otp/store');
        await updateDelivery(wamid, {
          delivery_status: s,
          delivery_error: errorPayload ? `${errorPayload.code}: ${errorPayload.message}` : null,
        });
        await safeSetJSON(`wa:otpstatus:${wamid}:${s}`, '1', 3600);
      }
    } catch {
      // OTP tick mirror is best-effort — CRM path above already succeeded
    }
  }

  // 2. Update CRM conversation thread message + emit real-time socket tick
  //    This is what drives the ✓ → ✓✓ → 🔵 ticks in the CRM inbox.
  await crmUpdateStatus({ wam_id: wamid, wa_id, status: s }).catch(() => {});

  logger.info('[WA Webhook] Status update', {
    extra: {
      wamid,
      wa_id,
      status: s,
      ...(errorPayload ? { error: errorPayload } : {}),
    },
  });
}
