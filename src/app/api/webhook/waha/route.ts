/**
 * @fileOverview WAHA Inbound Webhook
 *
 * Receives events from the self-hosted WAHA microservice:
 *   - event: "message"        → an incoming WhatsApp message from a customer
 *   - event: "session.status" → session lifecycle change (WORKING / SCAN_QR_CODE / STOPPED ...)
 *
 * Security:
 *   - WAHA signs every webhook payload with HMAC-SHA256 using WAHA_GATEWAY_SECRET.
 *   - The signature is sent in the `x-waha-signature` header over the RAW request body.
 *   - We must compute the HMAC against the raw body string (not re-stringified JSON).
 *
 * Effects:
 *   - Persists every inbound chat message to Firestore collection `whatsapp_messages`.
 *   - Forwards a `whatsapp:incoming` event to the WebSocket engine so the admin
 *     panel (`/admin/whatsapp`) sees live chats in real time.
 *   - Forwards `waha:status` updates to the admin room so the status pill flips
 *     instantly without waiting for the 5-min keepalive sweep.
 */

import { NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { initializeApp, getApps, cert } from 'firebase-admin/app';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GATEWAY_SECRET = process.env.WAHA_GATEWAY_SECRET || '';
const WS_URL         = process.env.WEBSOCKET_URL || 'http://localhost:3001';
const WS_SECRET      = process.env.WEBSOCKET_SECRET || '';

function ensureFirebase() {
  if (!getApps().length) {
    const key = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (!key) throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY is not configured');
    initializeApp({ credential: cert(JSON.parse(key)) });
  }
}

function verifySignature(rawBody: string, header: string | null): boolean {
  if (!GATEWAY_SECRET) return false;
  if (!header) return false;
  const expected = createHmac('sha256', GATEWAY_SECRET).update(rawBody).digest('hex');
  try {
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(header, 'hex');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function emitToWebSocket(event: string, data: unknown, room: string): Promise<void> {
  try {
    await fetch(`${WS_URL}/internal/emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ws-secret': WS_SECRET },
      body: JSON.stringify({ event, data, room }),
      signal: AbortSignal.timeout(3000),
    });
  } catch (e) {
    console.warn(`[waha-webhook] WS emit failed event=${event}:`, (e as Error).message);
  }
}

type WahaPayload = {
  event?: string;
  session?: string;
  payload?: {
    id?: string;
    timestamp?: number;
    from?: string;
    fromMe?: boolean;
    to?: string;
    body?: string;
    hasMedia?: boolean;
    type?: string;
    mediaUrl?: string;
    notifyName?: string;
    status?: string;
  };
};

export async function POST(req: Request) {
  const rawBody = await req.text();
  const sig     = req.headers.get('x-waha-signature');

  if (!verifySignature(rawBody, sig)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let body: WahaPayload;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Malformed JSON' }, { status: 400 });
  }

  const event   = body.event ?? '';
  const session = body.session ?? process.env.WAHA_SESSION ?? 'default';

  // ── Inbound chat message ──────────────────────────────────────────────────
  if (event === 'message' && body.payload && body.payload.fromMe !== true) {
    try {
      ensureFirebase();
      const db = getFirestore();
      const p  = body.payload;
      // WAHA `from` is typically "237xxxxxxxxx@c.us" — strip the suffix to get the phone.
      const phone = (p.from || '').split('@')[0];

      await db.collection('whatsapp_messages').add({
        provider: 'waha',
        session,
        direction: 'inbound',
        messageId: p.id ?? null,
        phone,
        from: p.from ?? null,
        to: p.to ?? null,
        body: p.body ?? '',
        type: p.type ?? 'text',
        hasMedia: p.hasMedia === true,
        mediaUrl: p.mediaUrl ?? null,
        notifyName: p.notifyName ?? null,
        wahaTimestamp: typeof p.timestamp === 'number' ? p.timestamp : null,
        receivedAt: FieldValue.serverTimestamp(),
        read: false,
      });

      await emitToWebSocket('whatsapp:incoming', {
        phone,
        body: p.body ?? '',
        notifyName: p.notifyName ?? null,
        type: p.type ?? 'text',
        hasMedia: p.hasMedia === true,
        receivedAt: Date.now(),
      }, 'admin');
    } catch (e) {
      console.error('[waha-webhook] failed to store inbound message:', (e as Error).message);
      return NextResponse.json({ error: 'storage failed' }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  }

  // ── Session status change ─────────────────────────────────────────────────
  if (event === 'session.status') {
    const status = body.payload?.status ?? 'UNKNOWN';
    await emitToWebSocket('waha:status', { status, session }, 'admin');
    return NextResponse.json({ ok: true });
  }

  // Unhandled event types are acknowledged so WAHA doesn't retry forever.
  return NextResponse.json({ ok: true, ignored: event });
}

// Lightweight health check so you can `curl ${WAHA_WEBHOOK_URL}` and see it's alive.
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'waha-inbound-webhook',
    signed: Boolean(GATEWAY_SECRET),
  });
}
