/**
 * @fileOverview Boxo adapter — request signing.
 *
 * Boxo signs requests from Boxo → EataLyft; EataLyft signs callbacks
 * (complete-order, webhooks, events) Boxo → EataLyft. The scheme and keys are
 * taken from the Boxo dashboard / official docs only.
 *
 * Keys live in env (server scope only):
 *   BOXO_WEBHOOK_SECRET  — Boxo → EataLyft verification key (shared secret,
 *     or Boxo's public key once the docs confirm an asymmetric scheme).
 *   BOXO_CALLBACK_SECRET — EataLyft → Boxo signing key for callbacks.
 *
 * Rotation procedure: add the new key as a second env var, verify against both
 * keys during a grace window, then retire the old one. Never log keys.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createVerify } from 'node:crypto';

export const BOXO_WEBHOOK_SECRET = process.env.BOXO_WEBHOOK_SECRET ?? '';
export const BOXO_CALLBACK_SECRET = process.env.BOXO_CALLBACK_SECRET ?? '';

/** Verify an HMAC-SHA256 signature over the raw request body. */
export function verifyBoxoSignature(rawBody: string, signature: string, secret: string = BOXO_WEBHOOK_SECRET): boolean {
  if (!secret || !signature) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(signature, 'utf8'));
}

/** Verify an `t=...,v1=...` style signature (timestamp + HMAC over `${t}.${body}`). */
export function verifyBoxoTimestampedSignature(rawBody: string, header: string, secret: string = BOXO_WEBHOOK_SECRET, maxAgeMs = 5 * 60 * 1000): boolean {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!t || !v1 || Date.now() - t > maxAgeMs) return false;
  const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(v1, 'utf8'));
}

/** Sign a callback body for Boxo (HMAC-SHA256 hex over the raw body). */
export function signBoxoCallback(rawBody: string, secret: string = BOXO_CALLBACK_SECRET): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

/** Verify a Boxo signature with Boxo's public key (asymmetric scheme, when Boxo provides one). */
export function verifyBoxoPublicKeySignature(rawBody: string, signature: string, publicKeyPem: string): boolean {
  try {
    const verifier = createVerify('SHA256');
    verifier.update(rawBody);
    verifier.end();
    return verifier.verify(publicKeyPem, signature, 'base64');
  } catch {
    return false;
  }
}
