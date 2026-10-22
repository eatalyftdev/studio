/**
 * @fileOverview Boxo adapter — inbound authentication for platform → host calls.
 *
 * The host "Create order payment URL" and "Get order payment status URL" are
 * called by the Boxo platform with either:
 *   Authorization: Basic <base64(hostapp_client_id:hostapp_secret_key)>
 *   Authorization: Token <base64(hostapp_client_id:hostapp_secret_key)>
 * plus an `X-User-ID` header carrying the EataLyft user reference.
 *
 * Verification is constant-time, fails closed when Boxo is unconfigured, and
 * never echoes credentials. Never log the Authorization header or its decoded
 * value.
 */
import { timingSafeEqual } from 'node:crypto';
import { BoxoAuthError, BOXO_NOT_CONFIGURED } from './boxo.errors';
import { loadBoxoConfig } from './boxo.config';

export interface BoxoPlatformCaller {
  /** Host-app client id that authenticated the request. */
  readonly clientId: string;
  /** `X-User-ID` header, when present. */
  readonly userId?: string;
}

const ALLOWED_SCHEMES = new Set(['basic', 'token']);

/** Decode `base64(client_id:secret_key)`; returns null on any malformed input. */
export function parseBoxoAuthorization(raw: string | null): { scheme: string; clientId: string; secret: string } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const space = trimmed.indexOf(' ');
  if (space <= 0) return null;

  const scheme = trimmed.slice(0, space).toLowerCase();
  if (!ALLOWED_SCHEMES.has(scheme)) return null;

  const credential = trimmed.slice(space + 1).trim();
  if (!credential) return null;

  let decoded: string;
  try {
    decoded = Buffer.from(credential, 'base64').toString('utf8');
  } catch {
    return null;
  }

  const sep = decoded.indexOf(':');
  if (sep <= 0) return null;

  const clientId = decoded.slice(0, sep);
  const secret = decoded.slice(sep + 1);
  if (!clientId || !secret) return null;
  return { scheme, clientId, secret };
}

/** Constant-time string compare that does not short-circuit on length. */
export function timingSafeEqualString(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) {
    // Still compare equal-length buffers so timing does not reveal the prefix.
    const padded = Buffer.alloc(left.length);
    right.copy(padded);
    timingSafeEqual(left, padded);
    return false;
  }
  return timingSafeEqual(left, right);
}

/**
 * Verify a Boxo platform request. Throws `BoxoAuthError` (401) or
 * `BOXO_NOT_CONFIGURED` (503) — callers map those to HTTP responses.
 */
export function verifyBoxoPlatformAuth(authHeader: string | null, xUserId?: string | null): BoxoPlatformCaller {
  const cfg = loadBoxoConfig();
  if (!cfg) throw BOXO_NOT_CONFIGURED;

  const parsed = parseBoxoAuthorization(authHeader);
  if (!parsed) throw new BoxoAuthError('Missing or malformed Boxo authorization header.');

  const clientOk = timingSafeEqualString(parsed.clientId, cfg.clientId);
  const secretOk = timingSafeEqualString(parsed.secret, cfg.clientSecret);
  if (!clientOk || !secretOk) throw new BoxoAuthError('Invalid Boxo platform credentials.');

  const userId = xUserId?.trim();
  return { clientId: cfg.clientId, userId: userId || undefined };
}
