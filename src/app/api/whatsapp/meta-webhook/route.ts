/**
 * /api/whatsapp/meta-webhook  —  Meta Cloud API → Eatalyft → Jarvis Bridge
 *
 * GET  → Meta verification handshake (hub.challenge echo)
 * POST → Inbound message webhook. Validates HMAC signature, normalises the
 *        Meta payload, then forwards to the Jarvis Python Bridge for AI
 *        processing (intent extraction + Whisper for voice notes).
 *
 * Voice handling:
 *   When `messages[*].type === 'audio'`, the payload includes the Meta
 *   `media_id`. We forward both the id and a short-lived signed media URL we
 *   resolve from the Graph API. The Jarvis Bridge downloads the bytes using
 *   its own WHATSAPP_TOKEN, runs Whisper, then continues with text intent
 *   extraction. Eatalyft never persists audio bytes.
 *
 * Security:
 *   - Strict HMAC-SHA256 on `X-Hub-Signature-256` (toggle via
 *     SIGNATURE_VALIDATION). Soft-pass only allowed in non-prod.
 *   - The forward to the Jarvis Bridge is authenticated with
 *     `Authorization: Bearer <JARVIS_SERVICE_KEY>` so the Bridge can
 *     verify it really came from us.
 *
 * Env:
 *   - META_APP_SECRET, WEBHOOK_VERIFY_TOKEN     (signature + handshake)
 *   - JARVIS_BRIDGE_URL                          e.g. https://jarvis.eatalyft.cm
 *   - JARVIS_SERVICE_KEY (or EATALYFT_API_KEY)  shared secret with the Bridge
 *   - WHATSAPP_TOKEN                             needed to resolve audio media URLs
 */

import { NextRequest, NextResponse } from 'next/server';
import { logJarvisEvent } from '@/lib/jarvis-logger';
import { verifyMetaSubscription, verifyMetaSignature } from '@/lib/meta-webhook';
import { logger } from '@/lib/server-logger';
import { saveIncomingMessage, type MessageType } from '@/lib/whatsapp-crm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v19.0';

interface NormalisedMessage {
  message_id: string;
  from: string;            // E.164 without leading '+'
  type: 'text' | 'audio' | 'image' | 'interactive' | 'unsupported';
  text?: string;
  audio?: {
    media_id: string;
    mime_type?: string;
    media_url?: string;    // short-lived Graph URL (Bridge must use its own token to fetch)
  };
  timestamp?: string;
  contact_name?: string;
}

export function GET(req: NextRequest) {
  return verifyMetaSubscription(req);
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const sig = req.headers.get('x-hub-signature-256');
  if (!verifyMetaSignature(raw, sig)) {
    logger.warn('[meta-webhook] signature rejected', { route: '/api/whatsapp/meta-webhook' });
    void logJarvisEvent({ kind: 'webhook', level: 'warn', message: 'signature rejected', route: '/api/whatsapp/meta-webhook' });
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 });
  }

  let payload: any;
  try { payload = JSON.parse(raw || '{}'); } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  // Acknowledge to Meta immediately; do the rest in the background so we
  // never exceed Meta's webhook timeout.
  void processWebhook(payload).catch(err => {
    logger.error('[meta-webhook] async processing failed', {
      route: '/api/whatsapp/meta-webhook',
      extra: { error: err instanceof Error ? err.message : String(err) },
    });
  });

  return NextResponse.json({ received: true });
}

async function processWebhook(payload: any): Promise<void> {
  const messages = collectMessages(payload);
  if (messages.length === 0) return;

  /* ── Always persist to Firestore CRM ──────────────────────────────────── */
  await Promise.all(messages.map(m => {
    const type: MessageType =
      m.type === 'text'        ? 'text'
      : m.type === 'audio'     ? 'audio'
      : m.type === 'image'     ? 'image'
      : m.type === 'interactive' ? 'interactive'
      : 'unknown';

    return saveIncomingMessage({
      wa_id:        m.from,
      wam_id:       m.message_id,
      type,
      text:         m.text ?? null,
      media_id:     m.audio?.media_id ?? null,
      timestamp:    m.timestamp ?? null,
      contact_name: m.contact_name ?? null,
    }).catch(err => {
      logger.warn('[meta-webhook] CRM persist failed', {
        extra: { error: err instanceof Error ? err.message : String(err), from: m.from },
      });
    });
  }));

  /* ── Forward to Jarvis Bridge (optional) ──────────────────────────────── */
  const bridgeUrl = process.env.JARVIS_BRIDGE_URL;
  const key = process.env.JARVIS_SERVICE_KEY || process.env.EATALYFT_API_KEY;

  if (!bridgeUrl || !key) {
    logger.warn('[meta-webhook] JARVIS bridge not configured — CRM-only mode', {
      extra: { count: messages.length },
    });
    return;
  }

  await Promise.all(messages.map(m => forwardToBridge(bridgeUrl, key, m)));
}

function collectMessages(payload: any): NormalisedMessage[] {
  const out: NormalisedMessage[] = [];
  const entries = Array.isArray(payload?.entry) ? payload.entry : [];
  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      const value = change?.value || {};
      const contacts: any[] = Array.isArray(value.contacts) ? value.contacts : [];
      const contactName = contacts[0]?.profile?.name;
      const msgs: any[] = Array.isArray(value.messages) ? value.messages : [];
      for (const m of msgs) {
        out.push(normaliseMessage(m, contactName));
      }
    }
  }
  return out;
}

function normaliseMessage(m: any, contactName?: string): NormalisedMessage {
  const base: NormalisedMessage = {
    message_id: m.id,
    from: String(m.from || '').replace(/^\+/, ''),
    type: 'unsupported',
    timestamp: m.timestamp,
    contact_name: contactName,
  };
  switch (m.type) {
    case 'text':
      return { ...base, type: 'text', text: m.text?.body };
    case 'audio':
    case 'voice':
      return {
        ...base,
        type: 'audio',
        audio: {
          media_id: m.audio?.id || m.voice?.id,
          mime_type: m.audio?.mime_type || m.voice?.mime_type,
        },
      };
    case 'image':
      return { ...base, type: 'image' };
    case 'interactive':
      return {
        ...base,
        type: 'interactive',
        text: m.interactive?.button_reply?.title || m.interactive?.list_reply?.title,
      };
    default:
      return base;
  }
}

async function resolveMediaUrl(mediaId: string): Promise<string | undefined> {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) return undefined;
  try {
    const r = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(mediaId)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (!r.ok) return undefined;
    const j = await r.json().catch(() => ({}));
    return typeof j?.url === 'string' ? j.url : undefined;
  } catch {
    return undefined;
  }
}

async function forwardToBridge(bridgeUrl: string, key: string, msg: NormalisedMessage): Promise<void> {
  if (msg.type === 'audio' && msg.audio?.media_id) {
    msg.audio.media_url = await resolveMediaUrl(msg.audio.media_id);
  }
  const url = `${bridgeUrl.replace(/\/+$/, '')}/process_message`;
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
        'X-Service': 'eatalyft',
      },
      body: JSON.stringify(msg),
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      logger.warn('[meta-webhook] Bridge non-2xx', {
        extra: { status: r.status, body: txt.slice(0, 200), from: msg.from, type: msg.type },
      });
      void logJarvisEvent({
        kind: 'bridge', level: 'warn', message: `bridge ${r.status}`,
        route: '/api/whatsapp/meta-webhook', phone: msg.from,
        httpStatus: r.status, ok: false,
        extra: { type: msg.type, body: txt.slice(0, 200) },
      });
    } else {
      void logJarvisEvent({
        kind: 'bridge', level: 'info', message: 'forwarded to bridge',
        route: '/api/whatsapp/meta-webhook', phone: msg.from,
        httpStatus: r.status, ok: true,
        extra: { type: msg.type },
      });
    }
  } catch (err) {
    logger.error('[meta-webhook] Bridge forward failed', {
      extra: { error: err instanceof Error ? err.message : String(err), from: msg.from },
    });
    void logJarvisEvent({
      kind: 'bridge', level: 'error', message: 'bridge forward failed',
      route: '/api/whatsapp/meta-webhook', phone: msg.from, ok: false,
      extra: { error: err instanceof Error ? err.message : String(err) },
    });
  }
}
