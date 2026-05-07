/**
 * @fileOverview GET|POST /api/webhooks/whatsapp
 *
 * Canonical Meta WhatsApp Cloud API webhook endpoint (v23.0).
 * Register this URL in Meta App Dashboard > WhatsApp > Configuration > Webhook.
 *
 * GET  — Meta verification handshake (hub.challenge echo)
 * POST — Inbound messages + delivery status updates
 *
 * Features:
 *   - HMAC-SHA256 signature verification (WHATSAPP_APP_SECRET or META_APP_SECRET)
 *   - Idempotency check: skips already-processed wamids
 *   - Saves inbound messages to Firestore (whatsapp_messages + wa_conversations)
 *   - Detects STOP/UNSUBSCRIBE → auto opt-out
 *   - Updates delivery status (sent/delivered/read/failed)
 *   - Sends read receipts for inbound messages
 *   - Emits real-time socket events (wa:message:new, wa:message:status)
 *   - Zero auth middleware — Meta's verification is the HMAC signature
 *
 * Env:
 *   WHATSAPP_APP_SECRET | META_APP_SECRET   — for signature validation
 *   WHATSAPP_VERIFY_TOKEN | WEBHOOK_VERIFY_TOKEN — for GET handshake
 */

import { NextRequest, NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { saveIncomingMessage, type MessageType } from '@/lib/whatsapp-crm';
import { markAsRead, updateMessageStatus } from '@/lib/whatsapp/sendMessage';
import { optOut, isOptOutMessage, upsertContact } from '@/lib/whatsapp/contacts';
import { sendTextMessage } from '@/lib/whatsapp/sendMessage';
import type { WebhookPayload } from '@/lib/whatsapp/types';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ── Env helpers ──────────────────────────────────────────────────────────────

const appSecret = () =>
  process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET || '';

const verifyToken = () =>
  process.env.WHATSAPP_VERIFY_TOKEN || process.env.WEBHOOK_VERIFY_TOKEN || '';

// ── GET — Webhook verification handshake ─────────────────────────────────────

export function GET(req: NextRequest): NextResponse {
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token && token === verifyToken()) {
    return new NextResponse(challenge ?? '', { status: 200 });
  }
  logger.warn('[WA Webhook] Verification failed');
  return new NextResponse('Forbidden', { status: 403 });
}

// ── POST — Incoming message processing ───────────────────────────────────────

export async function POST(req: NextRequest): Promise<NextResponse> {
  const raw = await req.text();

  // Signature verification
  const sig = req.headers.get('x-hub-signature-256');
  if (!verifySignature(raw, sig)) {
    logger.warn('[WA Webhook] Invalid signature');
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 });
  }

  // Always respond 200 immediately; process in background
  void processPayload(raw).catch(err => {
    logger.error('[WA Webhook] Processing failed', {
      extra: { error: err instanceof Error ? err.message : String(err) },
    });
  });

  return NextResponse.json({ received: true });
}

// ── Signature verification ────────────────────────────────────────────────────

function verifySignature(raw: string, sig: string | null): boolean {
  const secret = appSecret();
  if (!secret) {
    if (process.env.NODE_ENV !== 'production') return true; // soft-pass in dev
    logger.warn('[WA Webhook] WHATSAPP_APP_SECRET not set in production');
    return false;
  }
  if (!sig) return process.env.NODE_ENV !== 'production';

  try {
    const expected = createHmac('sha256', secret).update(raw).digest('hex');
    const received = sig.replace('sha256=', '');
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(received, 'hex');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

// ── Payload processor ─────────────────────────────────────────────────────────

async function processPayload(raw: string): Promise<void> {
  let payload: WebhookPayload;
  try { payload = JSON.parse(raw); } catch { return; }
  if (payload.object !== 'whatsapp_business_account') return;

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value) continue;

      // Process inbound messages
      for (const msg of value.messages ?? []) {
        await processMessage(msg, value.contacts ?? []).catch(err => {
          logger.warn('[WA Webhook] Message processing failed', {
            extra: { wamid: msg.id, error: String(err) },
          });
        });
      }

      // Process delivery/read status updates
      for (const status of value.statuses ?? []) {
        await processStatus(status).catch(() => {});
      }
    }
  }
}

async function processMessage(msg: any, contacts: any[]): Promise<void> {
  const from: string = msg.from;
  const wamid: string = msg.id;
  const timestamp: string = msg.timestamp;
  const contact = contacts.find(c => c.wa_id === from);
  const contactName: string | null = contact?.profile?.name ?? null;

  // Extract message content
  let type: MessageType = 'unknown';
  let text: string | null = null;
  let mediaId: string | null = null;

  if (msg.type === 'text') { type = 'text'; text = msg.text?.body ?? null; }
  else if (msg.type === 'image') { type = 'image'; mediaId = msg.image?.id ?? null; }
  else if (msg.type === 'audio') { type = 'audio'; mediaId = msg.audio?.id ?? null; }
  else if (msg.type === 'document') { type = 'document'; mediaId = msg.document?.id ?? null; }
  else if (msg.type === 'video') { type = 'video'; mediaId = msg.video?.id ?? null; }
  else if (msg.type === 'interactive') { type = 'interactive'; text = msg.interactive?.button_reply?.title ?? msg.interactive?.list_reply?.title ?? null; }
  else if (msg.type === 'location') { type = 'unknown'; text = `Location: ${msg.location?.latitude},${msg.location?.longitude}`; }

  // Upsert contact record
  upsertContact({ phoneNumber: from, displayName: contactName ?? undefined }).catch(() => {});

  // Opt-out detection
  if (type === 'text' && text && isOptOutMessage(text)) {
    await optOut(from);
    sendTextMessage({
      to: from,
      body: 'You have been unsubscribed from EataLyft WhatsApp notifications. Reply START to re-subscribe.',
      sentByAdmin: false,
    }).catch(() => {});
    return;
  }

  // Persist to Firestore CRM (existing wa_conversations collection)
  await saveIncomingMessage({
    wa_id: from,
    wam_id: wamid,
    type,
    text,
    media_id: mediaId,
    timestamp,
    contact_name: contactName,
  }).catch(() => {});

  // Send read receipt
  markAsRead(wamid).catch(() => {});
}

async function processStatus(status: any): Promise<void> {
  const wamid: string = status.id;
  const s: 'sent' | 'delivered' | 'read' | 'failed' = status.status;
  const errors = status.errors?.[0];

  await updateMessageStatus(wamid, s, errors ? {
    code: String(errors.code),
    message: errors.title ?? errors.message,
  } : undefined);

  // Emit admin socket event for failed messages
  if (s === 'failed') {
    const wsUrl = process.env.WS_INTERNAL_URL || 'http://localhost:3001';
    const secret = process.env.WEBSOCKET_SECRET || '';
    fetch(`${wsUrl}/internal/emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ws-secret': secret },
      body: JSON.stringify({
        room: 'admin',
        event: 'wa:message:status',
        data: { wamid, status: s, error: errors },
      }),
      signal: AbortSignal.timeout(3_000),
    }).catch(() => {});
  }
}
