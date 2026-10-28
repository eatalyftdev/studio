/**
 * EataLyft PayCore — Security Utilities
 *
 * Purpose: HMAC signature verification for Fapshi webhooks and other provider webhooks.
 * Per SPEC §5: Webhook secrets stored as env vars, never hard-coded.
 * Per SPEC §20-21: Separate secrets for collections and disbursements.
 */

import crypto from 'node:crypto';

/**
 * Verify an HMAC-SHA256 signature on the raw request body.
 * Used by webhook handlers to authenticate provider webhooks.
 * Per SPEC §20: `x-fapshi-signature` header with collections webhook.
 * Per SPEC §21: `x-fapshi-signature` header with disbursements webhook.
 * 
 * The signature is expected to be a hex-encoded HMAC-SHA256 of the raw body
 * using the webhook secret as the key.
 */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  webhookSecret: string
): boolean {
  if (!rawBody || !signatureHeader || !webhookSecret) return false;

  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody, 'utf8')
    .digest('hex');

  const got = String(signatureHeader).trim().toLowerCase();

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(got, 'utf8');
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}

/**
 * Extract the webhook secret based on the service type.
 * Per SPEC §5: Different secrets for collections and disbursements.
 */
export function getWebhookSecret(service: 'collections' | 'disbursements'): string {
  switch (service) {
    case 'collections':
      return process.env.FAPSHI_COLLECTION_WEBHOOK_SECRET || '';
    case 'disbursements':
      return process.env.FAPSHI_DISBURSEMENT_WEBHOOK_SECRET || '';
    default:
      return '';
  }
}

/**
 * Parse the Fapshi webhook payload and extract key fields.
 * Per SPEC §20-21: Returns event type, provider transaction ID, and external reference.
 */
export interface ParsedFapshiWebhook {
  eventType?: string;
  providerTransactionId?: string;
  externalReference?: string;
  amount?: number;
  currency?: string;
  status?: string;
  reference?: string;
}

/**
 * Parse a Fapshi webhook payload from raw body.
 */
export function parseFapshiWebhook(rawBody: string): ParsedFapshiWebhook {
  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return {};
  }

  const type = String(payload?.eventType ?? payload?.type ?? '').trim();

  // Map event types to our internal status
  const statusMap: Record<string, string> = {
    'payment.succeeded': 'succeeded',
    'payment.failed': 'failed',
    'payment.pending': 'pending',
    'payment.processing': 'processing',
    'transfer.succeeded': 'succeeded',
    'transfer.failed': 'failed',
  };

  const status = type ? statusMap[type] : undefined;

  return {
    eventType: type,
    providerTransactionId: payload?.providerTransactionId ?? payload?.id,
    externalReference: payload?.externalReference ?? payload?.externalId,
    amount: payload?.amount,
    currency: payload?.currency,
    status,
    reference: payload?.reference,
  };
}

/**
 * Webhook body reader for Next.js API routes.
 * Ensures we get the raw body for signature verification.
 */
export async function readWebhookBody(request: Request): Promise<string> {
  // Read the raw body as text for signature verification
  const contentType = request.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    const json = await request.json();
    return JSON.stringify(json);
  }

  // Return raw text body
  const text = await request.text();
  return text;
}

export { verifyWebhookSignature, getWebhookSecret, parseFapshiWebhook, readWebhookBody };