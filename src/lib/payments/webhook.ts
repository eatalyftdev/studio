/**
 * EataLyft Payments — Shared Webhook Signature Verification (Notch Pay).
 *
 * Notch scheme: x-notch-signature = HMAC-SHA256 hex of RAW body with
 * NOTCHPAY_WEBHOOK_HASH. No timestamp is signed → replay protection comes
 * from event-id dedup (notchpay_events) + retrievePayment() re-verify.
 * Drain-only MeSomb verifier is kept below for pre-cutover reconciliation.
 */
import { createHmac, timingSafeEqual } from 'crypto';
import { verifyNotchSignature } from '@/lib/notchpay-service';

export function verifyNotchWebhook(rawBody: string, signatureHeader: string | null): WebhookVerifyResult {
  const hashKey = process.env.NOTCHPAY_WEBHOOK_HASH || '';
  if (!signatureHeader) return { ok: false, reason: 'Missing x-notch-signature header', rawBody };
  if (!hashKey) return { ok: false, reason: 'NOTCHPAY_WEBHOOK_HASH not configured', rawBody };
  if (!rawBody) return { ok: false, reason: 'Empty raw request body', rawBody };
  const ok = verifyNotchSignature(rawBody, signatureHeader, hashKey);
  return ok ? { ok: true, reason: 'ok', rawBody } : { ok: false, reason: 'Signature mismatch', rawBody };
}

export interface WebhookVerifyResult {
  ok: boolean;
  reason: string;
  timestamp?: number;
  eventId?: string | null;
  /** The verified raw body, returned for handlers that parse it lazily. */
  rawBody: string;
}

/** Drain-only MeSomb verifier (pre-cutover in-flight txns). Do not use for new payments. */
export function verifyMeSombSignature(
  rawBody: string,
  signatureHeader: string | null,
): WebhookVerifyResult {
  if (!signatureHeader) {
    return { ok: false, reason: 'Missing X-MeSomb-Webhook-Signature header', rawBody };
  }
  const secret = process.env.MESOMB_WEBHOOK_SECRET;
  if (!secret) {
    return { ok: false, reason: 'MESOMB_WEBHOOK_SECRET not configured on the main app', rawBody };
  }
  if (!rawBody) {
    return { ok: false, reason: 'Empty raw request body', rawBody };
  }

  const parts = signatureHeader.split(',').map((p) => p.trim());
  const tPart = parts.find((p) => p.startsWith('t='));
  const vPart = parts.find((p) => p.startsWith('v1='));
  if (!tPart || !vPart) {
    return { ok: false, reason: 'Malformed signature header (expected t=<ts>,v1=<sig>)', rawBody };
  }

  const timestamp = Number(tPart.slice(2));
  const signature = vPart.slice(3);
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return { ok: false, reason: 'Invalid signature timestamp', rawBody };
  }

  // Replay protection: reject timestamps older than 5 minutes.
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > 300) {
    return { ok: false, reason: 'Signature timestamp outside 5-minute tolerance (replay?)', timestamp, rawBody };
  }

  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');

  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signature, 'hex');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: 'Signature mismatch — payload tampered or wrong secret', timestamp, rawBody };
  }
  return { ok: true, reason: 'ok', timestamp, rawBody };
}

/** Extract X-MeSomb-Webhook-Event-Id (sent with v2 event envelopes) for dedup. */
export function extractWebhookEventId(headers: Headers): string | null {
  const id = headers.get('x-mesomb-webhook-event-id');
  return id && id.trim() ? id.trim() : null;
}