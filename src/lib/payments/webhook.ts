/**
 * EataLyft Payments — Shared Webhook Signature Verification
 *
 * MeSomb webhook scheme (docs.mesomb.com, v2+):
 *   X-MeSomb-Webhook-Signature: t=<unix_ts>,v1=<hmac-sha256 hex>
 *   Signed payload = `${t}.<raw_body>`  (HMAC-SHA256 with MESOMB_WEBHOOK_SECRET)
 *
 * Security posture:
 *   - Fail closed: missing/garbled header ⇒ 401.
 *   - Constant-time comparison to defeat timing attacks.
 *   - 5-minute timestamp tolerance blocks replay attacks; nonce/DEDUP happens
 *     in the handler via the event id and the transaction status guard.
 *
 * Kept here (rather than in the route) so every payment provider can reuse the
 * same verification entry point; other providers provide their own verifier
 * through the `verifyWebhook` hook in PaymentProvider.
 */
import { createHmac, timingSafeEqual } from 'crypto';

export interface WebhookVerifyResult {
  ok: boolean;
  reason: string;
  timestamp?: number;
  eventId?: string | null;
  /** The verified raw body, returned for handlers that parse it lazily. */
  rawBody: string;
}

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