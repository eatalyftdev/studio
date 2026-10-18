/**
 * Opaque signed token for ticket QR codes (ITEM 11). Server-only.
 *
 * The QR image encodes THIS token (prefix `eyt1.`), not passenger data, so a
 * scanned code carries no name/phone/amount. The token is an HMAC-SHA256 over
 * `eyt1.<payload>` (payload = base64url JSON `{ b: bookingId, e: expSec }`),
 * verified with a timing-safe compare. Sign and verify share one secret
 * (`TICKET_QR_SECRET`); without it signing returns null and the caller falls
 * back to the legacy inline-QR template.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const QR_TOKEN_PREFIX = 'eyt1';

export interface QrTokenPayload {
  bookingId: string;
  exp: number;
}

function b64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Buffer {
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

function sign(secret: string, data: string): string {
  return b64url(createHmac('sha256', secret).update(data).digest());
}

/** Secret from env, or null when unset (feature degrades gracefully). */
export function ticketQrSecret(): string | null {
  return process.env.TICKET_QR_SECRET || null;
}

/** Sign a token for `bookingId`. Returns null when no secret is configured. */
export function signTicketToken(
  bookingId: string,
  opts: { secret?: string | null; ttlSeconds?: number; nowMs?: number } = {},
): string | null {
  const secret = opts.secret ?? ticketQrSecret();
  if (!secret || !bookingId) return null;
  const nowMs = opts.nowMs ?? Date.now();
  const ttl = opts.ttlSeconds ?? 60 * 60 * 24 * 30; // 30 days
  const exp = Math.floor(nowMs / 1000) + ttl;
  const body = `${QR_TOKEN_PREFIX}.${b64url(Buffer.from(JSON.stringify({ b: bookingId, e: exp }), 'utf8'))}`;
  return `${body}.${sign(secret, body)}`;
}

/** Verify a token; returns the payload or null (bad shape, bad sig, expired). */
export function verifyTicketToken(
  token: string | null | undefined,
  opts: { secret?: string | null; nowMs?: number } = {},
): QrTokenPayload | null {
  const secret = opts.secret ?? ticketQrSecret();
  if (!secret || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== QR_TOKEN_PREFIX) return null;
  const body = `${parts[0]}.${parts[1]}`;
  const expected = sign(secret, body);
  const a = Buffer.from(parts[2]);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let wire: { b?: unknown; e?: unknown };
  try {
    wire = JSON.parse(fromB64url(parts[1]).toString('utf8')) as { b?: unknown; e?: unknown };
  } catch {
    return null;
  }
  if (!wire || typeof wire.b !== 'string' || typeof wire.e !== 'number') return null;
  const nowSec = Math.floor((opts.nowMs ?? Date.now()) / 1000);
  if (wire.e <= nowSec) return null;
  return { bookingId: wire.b, exp: wire.e };
}
