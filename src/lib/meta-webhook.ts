/**
 * @fileOverview EataLyft — Meta WhatsApp Webhook Security
 *
 * Two helpers that match Meta's webhook contract:
 *   - verifyMetaSubscription(req)   → handshake handler for GET requests
 *   - verifyMetaSignature(raw, sig) → HMAC-SHA256 check on POST payloads
 *
 * Meta signs every webhook POST with the app secret using HMAC-SHA256 and
 * places the digest in `X-Hub-Signature-256: sha256=<hex>`. We must validate
 * this against the *raw* request body, not the parsed JSON.
 *
 * Toggle the strictness with `SIGNATURE_VALIDATION=true|false` (default true
 * in production). When disabled, requests pass through with a logger warning
 * — useful for local development with ngrok.
 */

import { createHmac, timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/server-logger';

const APP_SECRET = () => process.env.META_APP_SECRET || '';
const VERIFY_TOKEN = () => process.env.WEBHOOK_VERIFY_TOKEN || '';

function strictMode(): boolean {
  const flag = process.env.SIGNATURE_VALIDATION;
  if (flag === undefined) return process.env.NODE_ENV === 'production';
  return flag !== 'false' && flag !== '0';
}

/**
 * GET handshake handler used by Meta to verify webhook ownership.
 * Returns the `hub.challenge` value when `hub.mode=subscribe` and
 * `hub.verify_token` matches WEBHOOK_VERIFY_TOKEN.
 */
export function verifyMetaSubscription(req: NextRequest): NextResponse {
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token && token === VERIFY_TOKEN()) {
    return new NextResponse(challenge ?? '', { status: 200 });
  }
  return new NextResponse('Forbidden', { status: 403 });
}

/**
 * Validates an `X-Hub-Signature-256` header against the raw request body.
 * Returns true when valid OR when strict mode is off and a soft-pass is OK.
 */
export function verifyMetaSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = APP_SECRET();
  if (!secret) {
    if (strictMode()) {
      logger.warn('[meta-webhook] META_APP_SECRET missing — rejecting request');
      return false;
    }
    logger.warn('[meta-webhook] META_APP_SECRET missing — soft-pass (dev mode)');
    return true;
  }
  if (!signatureHeader) {
    return !strictMode();
  }

  const expectedHex = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const provided = signatureHeader.startsWith('sha256=') ? signatureHeader.slice(7) : signatureHeader;

  let expectedBuf: Buffer;
  let providedBuf: Buffer;
  try {
    expectedBuf = Buffer.from(expectedHex, 'hex');
    providedBuf = Buffer.from(provided, 'hex');
  } catch {
    return false;
  }
  if (expectedBuf.length !== providedBuf.length) return false;
  return timingSafeEqual(expectedBuf, providedBuf);
}
