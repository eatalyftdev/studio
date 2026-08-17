import crypto from 'crypto';

/**
 * MeSomb Webhook Security Helpers (spec: docs.mesomb.com/development/webhooks)
 *
 * ── Signature (X-MeSomb-Webhook-Signature) ──────────────────────────────────
 *   Format:  t=<unix_ts>,v1=<hmac-sha256 hex>
 *   Signed payload:  `<timestamp>.<raw_body>`   (raw body EXACTLY as received)
 *   Algorithm:  HMAC-SHA256(webhook_signing_secret, signed_payload) → lowercase hex
 *   Reject timestamps older than 5 minutes (replay protection).
 *
 * ── Deduplication ───────────────────────────────────────────────────────────
 *   MeSomb may deliver the same event more than once (retries up to 72h,
 *   manual replay up to 90 days). Dedupe on the event id from either the
 *   X-MeSomb-Webhook-Event-Id header or the top-level `id` field.
 *
 * ── Event format (API version 2026-05-01) ───────────────────────────────────
 *   {
 *     "id": "evt_...", "object_type": "event",
 *     "event_type": "payment.transaction.succeeded",
 *     "api_version": "2026-05-01", "created_at": "...", "livemode": true,
 *     "data": { "object": { "id": "txn_...", "status": "succeeded",
 *                           "amount": 15000, "currency": "XAF",
 *                           "reference": "ORDER-10045" },
 *               "previous_attributes": { "status": "pending" } }
 *   }
 *   Legacy format (still accepted): { type, status, pk, transactionId, amount, ... }
 */

const DEFAULT_TOLERANCE_SECONDS = 300; // 5 minutes per MeSomb docs

/**
 * Verify the X-MeSomb-Webhook-Signature header against the raw request body.
 * @param {object} params
 * @param {string} params.rawBody - raw body exactly as received (do NOT re-serialize JSON)
 * @param {string|undefined} params.signatureHeader - value of X-MeSomb-Webhook-Signature
 * @param {string|undefined} params.secret - webhook signing secret (whsec_...)
 * @param {number} [params.toleranceSeconds=300] - allowed clock skew
 * @returns {{ ok: boolean, reason?: string }}
 */
export function verifyMeSombSignature({ rawBody, signatureHeader, secret, toleranceSeconds = DEFAULT_TOLERANCE_SECONDS }) {
  if (!signatureHeader) {
    return { ok: false, reason: 'Missing X-MeSomb-Webhook-Signature header' };
  }
  if (!secret) {
    return { ok: false, reason: 'MESOMB_WEBHOOK_SECRET not configured on this service' };
  }
  if (typeof rawBody !== 'string' || rawBody.length === 0) {
    return { ok: false, reason: 'Empty raw request body' };
  }

  const parts = signatureHeader.split(',').map((p) => p.trim());
  const timestampPart = parts.find((p) => p.startsWith('t='));
  const signaturePart = parts.find((p) => p.startsWith('v1='));

  if (!timestampPart || !signaturePart) {
    return { ok: false, reason: 'Malformed signature header (expected t=<ts>,v1=<sig>)' };
  }

  const timestamp = Number(timestampPart.slice(2));
  const signature = signaturePart.slice(3);
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return { ok: false, reason: 'Invalid signature timestamp' };
  }

  // Reject old timestamps (replay protection)
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > toleranceSeconds) {
    return { ok: false, reason: `Signature timestamp outside ${toleranceSeconds}s tolerance (replay?)` };
  }

  // HMAC-SHA256 over `<timestamp>.<raw_body>`
  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const received = Buffer.from(signature, 'hex');
  const computed = Buffer.from(expected, 'hex');
  if (received.length !== computed.length || !crypto.timingSafeEqual(received, computed)) {
    return { ok: false, reason: 'Signature mismatch — payload may be tampered or secret differs' };
  }

  return { ok: true };
}

/**
 * Extract the event id for deduplication — from the header first, then the body.
 * @param {object} params
 * @param {object} [params.headers] - raw headers (case-insensitive keys)
 * @param {object} [params.body] - parsed JSON body
 * @returns {string|null}
 */
export function extractEventId({ headers = {}, body = {} } = {}) {
  const lower = {};
  for (const [k, v] of Object.entries(headers)) lower[k.toLowerCase()] = v;

  const headerId = lower['x-mesomb-webhook-event-id'] || lower['x-mesomb-webhook-signature-event-id'];
  if (headerId && String(headerId).trim()) return String(headerId).trim();

  const bodyId = body?.id;
  if (bodyId && String(bodyId).trim()) return String(bodyId).trim();

  return null;
}

/**
 * Normalize either the new (2026-05-01) or legacy MeSomb event payload into a
 * single internal shape the business logic can consume.
 * @param {object} body - parsed JSON webhook body
 * @returns {object} unified event
 */
export function normalizeMeSombEvent(body = {}) {
  // New format: data.object holds the payment resource
  const object = body?.data?.object && typeof body.data.object === 'object'
    ? body.data.object
    : body;

  const rawStatus = String(object.status || body.status || '').toUpperCase().trim();
  const reference = object.reference || object.pk || object.trxID || body.reference || body.trxID || body.transactionRef || null;

  let status = 'unknown';
  if (['SUCCEEDED', 'SUCCESSFUL', 'SUCCESS', 'COMPLETED', 'PAID'].includes(rawStatus)) {
    status = 'success';
  } else if (['FAILED', 'FAIL', 'ERROR', 'CANCELLED', 'CANCELLED_BY_USER', 'EXPIRED', 'TIMEOUT'].includes(rawStatus)) {
    status = 'failed';
  } else if (rawStatus && rawStatus !== 'UNKNOWN') {
    status = 'processing'; // pending / initiated etc. — leave as-is
  }

  return {
    eventId: extractEventId({ body }),
    eventType: body.event_type || body.type || body.object_type || null,
    reference,
    status,
    rawStatus,
    amount: Number(object.amount ?? body.amount ?? 0) || 0,
    currency: object.currency || body.currency || 'XAF',
    gatewayTrxId: object.id || object.fin_trx_id || object.transactionId || body.fin_trx_id || body.pk || null,
    service: object.service || body.service || body.operator || null,
    phone: object.b_party || object.payer || body.b_party || body.phone || null,
    message: object.message || body.message || null,
    // keep the full original event so downstream handlers can store/audit it
    raw: body,
  };
}

/**
 * Forward the raw event to the main application webhook (single source of truth),
 * preserving the original MeSomb signature headers so the main app can verify.
 * @param {object} params
 * @param {string} params.url - e.g. https://eatalyft.cm/api/webhook/mesomb
 * @param {string} params.rawBody - raw body exactly as received
 * @param {object} params.headers - original headers (case-insensitive)
 * @param {number} [params.timeoutMs=10000]
 * @returns {Promise<{ ok: boolean, status?: number, error?: string }>}
 */
export async function forwardEvent({ url, rawBody, headers = {}, timeoutMs = 10000 }) {
  const lower = {};
  for (const [k, v] of Object.entries(headers)) lower[k.toLowerCase()] = v;

  const sig = lower['x-mesomb-webhook-signature'];
  const evtId = lower['x-mesomb-webhook-event-id'];
  const ts = lower['x-mesomb-webhook-request-timestamp'];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(sig ? { 'X-MeSomb-Webhook-Signature': sig } : {}),
        ...(evtId ? { 'X-MeSomb-Webhook-Event-Id': evtId } : {}),
        ...(ts ? { 'X-MeSomb-Webhook-Request-Timestamp': ts } : {}),
      },
      body: rawBody,
      signal: controller.signal,
    });

    if (!resp.ok) {
      const bodyText = await resp.text().catch(() => '');
      return { ok: false, status: resp.status, error: `Main app webhook returned ${resp.status}: ${bodyText.slice(0, 200)}` };
    }
    return { ok: true, status: resp.status };
  } catch (error) {
    return { ok: false, error: error.message };
  } finally {
    clearTimeout(timer);
  }
}
