/**
 * OTP crypto (Phase 1, server-only).
 * CSPRNG codes, HMAC-SHA256 storage hash (server pepper), timing-safe
 * compare, phone lookup hash, masked display, and single-use signup tokens
 * bound to (phone, state, expiry) with a server-side nonce record.
 */
import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';

function pepper(): string {
  return process.env.ADMIN_SECRET?.trim() || 'eatalyft-otp-pepper';
}

/** CSPRNG numeric code of `length` digits (leading zeros kept). */
export function randomCode(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) out += String(randomInt(0, 10));
  return out;
}

/** Storage hash: HMAC-SHA256(pepper, phone:code). */
export function hashCode(phoneDigits: string, code: string): string {
  return createHmac('sha256', pepper()).update(`${phoneDigits}:${code}`, 'utf8').digest('hex');
}

export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Stable lookup hash for a phone (no PII in indexes). */
export function hashPhone(phoneDigits: string): string {
  return createHash('sha256').update(`otp-phone:${phoneDigits}`, 'utf8').digest('hex');
}

/** Masked display: +237 6** *** 01 (country + first 2 + last 2 of national). */
export function maskPhone(e164: string, callingCodeDigits = ''): string {
  const national = callingCodeDigits && e164.startsWith(`+${callingCodeDigits}`)
    ? e164.slice(callingCodeDigits.length + 1)
    : e164.replace(/^\+/, '');
  if (national.length < 4) return '+•• ••• ••';
  return `+${callingCodeDigits || '••'} ${national.slice(0, 1)}** *** ${national.slice(-2)}`;
}

// ── Signup tokens ────────────────────────────────────────────────────
// token = base64url({ phone, state, exp, nonce }).sig
// The nonce hash lives in signup_sessions.token_hash; advancing state
// rotates it, so old tokens (skips/replays) fail the hash check.

export type SignupState = 'PHONE_PENDING' | 'PHONE_VERIFIED' | 'PROFILE_COMPLETE' | 'ACTIVE';

function b64urlEncode(s: string): string {
  return Buffer.from(s, 'utf8').toString('base64url');
}

export function issueSignupToken(phoneDigits: string, state: SignupState, nonce: string, ttlSec = 1800): { token: string; hash: string } {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const body = b64urlEncode(JSON.stringify({ phone: phoneDigits, state, exp, nonce }));
  const sig = createHmac('sha256', pepper()).update(`otp-signup.${body}`, 'utf8').digest('base64url');
  const token = `${body}.${sig}`;
  const hash = createHash('sha256').update(token, 'utf8').digest('hex');
  return { token, hash };
}

export function parseSignupToken(token: string): { phone: string; state: SignupState; exp: number; nonce: string } | null {
  try {
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const expected = createHmac('sha256', pepper()).update(`otp-signup.${body}`, 'utf8').digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { phone: string; state: SignupState; exp: number; nonce: string };
    if (!payload.phone || !payload.state || !Number.isFinite(payload.exp)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
