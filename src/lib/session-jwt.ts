/**
 * @fileOverview EataLyft — Edge-compatible Session JWT
 *
 * Mints and verifies HTTP-only session cookies using HS256 JWTs via `jose`.
 * Used by:
 *   - `/api/auth/session` (Node runtime) to mint after Firebase login
 *   - Root `middleware.ts` (edge runtime) to verify on every protected request
 *
 * Why a custom JWT instead of Firebase session cookies?
 *   - Firebase session cookies require the Admin SDK (Node-only) to verify.
 *     They cannot be verified at the edge.
 *   - A self-signed HS256 JWT can be verified anywhere with the secret.
 *   - We still verify the original Firebase ID token server-side before
 *     minting our own — Firebase remains the source of truth.
 *
 * Safe to import from edge middleware (uses Web Crypto via `jose`).
 */

import { SignJWT } from 'jose/jwt/sign';
import { jwtVerify } from 'jose/jwt/verify';
import type { JWTPayload } from 'jose';

/** Cookie name for the session JWT. Staging is host-only; production may share the apex. */
export const SESSION_COOKIE = '__eatalyft_session';

/** Hard ceiling on session lifetime. 14 days, per the session policy. */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

/** Session lifetime with explicit "Remember me": still capped at 14 days. */
export const SESSION_EXTENDED_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

/** JWT issuer claim. */
const ISSUER = 'eatalyft.cm';

/** JWT audience claim. */
const AUDIENCE = 'eatalyft-app';

/** Claims persisted inside the session JWT. */
export interface SessionClaims extends JWTPayload {
  /** Firebase UID */
  uid: string;
  /** Canonical role resolved from MariaDB `user_roles` (admin, vendor, agency, ...) */
  role: string;
  /** Optional email (null if user signed in via phone) */
  email?: string | null;
  /** When true the user must change their password before accessing any dashboard */
  mustChangePassword?: boolean;
  /**
   * Opaque per-session id. Identifies THIS device's session in the
   * `user_sessions` registry so it can be revoked individually. Carries no
   * authority on its own — the signature still covers it.
   */
  jti?: string;
}

let _cachedKey: Uint8Array | null = null;

/** Lazily resolve the signing key from env. Throws when not configured. */
function getKey(): Uint8Array {
  if (_cachedKey) return _cachedKey;
  const secret = process.env.SESSION_JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      'SESSION_JWT_SECRET must be set and at least 32 characters long.'
    );
  }
  _cachedKey = new TextEncoder().encode(secret);
  return _cachedKey;
}

/** True when `SESSION_JWT_SECRET` is configured (does NOT throw). */
export function isSessionConfigured(): boolean {
  const s = process.env.SESSION_JWT_SECRET;
  return !!s && s.length >= 32;
}

/** Random opaque session id (JWT `jti`). Not a secret, not derived from the uid. */
export function createSessionId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    /* fall through */
  }
  // Collision-safe enough for a registry key. Never used to derive authority.
  return `s_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Sign a new session JWT. Returns the compact JWT string.
 *
 * Pass `sessionId` (from createSessionId) to embed the opaque `jti` that the
 * `user_sessions` registry keys on. When omitted, an id is generated inline so
 * every session is still individually identifiable.
 */
export async function signSession(claims: {
  uid: string;
  role: string;
  email?: string | null;
  rememberMe?: boolean;
  mustChangePassword?: boolean;
  sessionId?: string;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const maxAge = claims.rememberMe
    ? SESSION_EXTENDED_MAX_AGE_SECONDS
    : SESSION_MAX_AGE_SECONDS;
  const sessionId = claims.sessionId ?? createSessionId();
  return new SignJWT({
    uid: claims.uid,
    role: claims.role,
    email: claims.email ?? null,
    jti: sessionId,
    ...(claims.mustChangePassword ? { mustChangePassword: true } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(now + maxAge)
    .setSubject(claims.uid)
    .setJti(sessionId)
    .sign(getKey());
}

/**
 * Verify a session JWT. Returns the claims on success, null on any failure
 * (expired, tampered, wrong issuer/audience, etc).
 *
 * Edge-runtime safe.
 */
export async function verifySession(token: string | undefined | null): Promise<SessionClaims | null> {
  if (!token) return null;
  if (!isSessionConfigured()) return null;
  try {
    const { payload } = await jwtVerify(token, getKey(), {
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    if (typeof payload.uid !== 'string' || typeof payload.role !== 'string') {
      return null;
    }
    return payload as SessionClaims;
  } catch {
    return null;
  }
}

/**
 * Build the cookie attributes for the session cookie.
 * Domain attribute is only set in production (browser ignores Domain on
 * localhost / IP addresses, and not setting it keeps dev cookies host-only).
 */
export function buildCookieAttributes(opts: { clearing?: boolean; rememberMe?: boolean } = {}): {
  name: string;
  value: string;
  options: {
    httpOnly: true;
    secure: boolean;
    sameSite: 'lax';
    path: '/';
    maxAge: number;
    domain?: string;
  };
} {
  const isProd = process.env.NODE_ENV === 'production';
  const apex = (process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm').toLowerCase();
  let appHost = apex;
  try {
    appHost = new URL(process.env.NEXT_PUBLIC_APP_URL || `https://${apex}`).hostname.toLowerCase();
  } catch {
    appHost = apex;
  }
  // Production and staging must not share browser session cookies. Only the
  // canonical apex app uses the shared subdomain cookie; staging stays host-only.
  const shareAcrossSubdomains = appHost === apex || appHost === `www.${apex}`;
  return {
    name: SESSION_COOKIE,
    value: '',
    options: {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: opts.clearing
        ? 0
        : opts.rememberMe
          ? SESSION_EXTENDED_MAX_AGE_SECONDS
          : SESSION_MAX_AGE_SECONDS,
      ...(isProd && shareAcrossSubdomains ? { domain: '.' + apex } : {}),
    },
  };
}
