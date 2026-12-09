/**
 * @fileOverview EataLyft — Access & Refresh Token System
 *
 * Issues and verifies two separate JWT types:
 *   - Access Token  — short-lived, role-based TTL, sent as Bearer token
 *   - Refresh Token — 30-day rotation, stored as a hash in MariaDB `user_sessions`
 *
 * Both use HS256 via `jose` (edge-runtime compatible).
 * Secret: SESSION_JWT_SECRET (same key as the session cookie — or set a
 *         dedicated AUTH_TOKEN_SECRET env var for stronger isolation).
 */

import { SignJWT, jwtVerify } from 'jose';
import type { JWTPayload } from 'jose';
import type { UserRole, AccessTokenPayload, RefreshTokenPayload } from './types';
import { ACCESS_TTL, REFRESH_TTL } from './types';

const ISSUER   = 'eatalyft.cm';
const AUDIENCE = 'eatalyft-api';

let _key: Uint8Array | null = null;

function getKey(): Uint8Array {
  if (_key) return _key;
  const secret =
    process.env.AUTH_TOKEN_SECRET ||
    process.env.SESSION_JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      'AUTH_TOKEN_SECRET (or SESSION_JWT_SECRET) must be set and ≥ 32 chars.'
    );
  }
  _key = new TextEncoder().encode(secret);
  return _key;
}

// ─── Access Token ─────────────────────────────────────────────────────────────

/** Mint a signed access token for the given user. */
export async function signAccessToken(payload: Omit<AccessTokenPayload, 'type' | 'issuedAt'>): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const ttl = ACCESS_TTL[payload.role];

  return new SignJWT({
    uid:       payload.uid,
    role:      payload.role,
    sessionId: payload.sessionId,
    issuedAt:  now,
    type:      'access',
  } satisfies AccessTokenPayload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(payload.uid)
    .setIssuedAt(now)
    .setExpirationTime(now + ttl)
    .sign(getKey());
}

/** Verify an access token. Returns the payload or null on any failure. */
export async function verifyAccessToken(token: string): Promise<(AccessTokenPayload & JWTPayload) | null> {
  try {
    const { payload } = await jwtVerify(token, getKey(), {
      issuer:   ISSUER,
      audience: AUDIENCE,
    });
    if (
      typeof payload['uid'] !== 'string' ||
      typeof payload['role'] !== 'string' ||
      payload['type'] !== 'access'
    ) return null;
    return payload as AccessTokenPayload & JWTPayload;
  } catch {
    return null;
  }
}

// ─── Refresh Token ────────────────────────────────────────────────────────────

/** Mint a signed refresh token. TTL is always 30 days regardless of role. */
export async function signRefreshToken(payload: Omit<RefreshTokenPayload, 'type' | 'issuedAt'>): Promise<string> {
  const now = Math.floor(Date.now() / 1000);

  return new SignJWT({
    uid:       payload.uid,
    role:      payload.role,
    sessionId: payload.sessionId,
    issuedAt:  now,
    type:      'refresh',
  } satisfies RefreshTokenPayload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(payload.uid)
    .setIssuedAt(now)
    .setExpirationTime(now + REFRESH_TTL)
    .sign(getKey());
}

/** Verify a refresh token. Returns the payload or null on any failure. */
export async function verifyRefreshToken(token: string): Promise<(RefreshTokenPayload & JWTPayload) | null> {
  try {
    const { payload } = await jwtVerify(token, getKey(), {
      issuer:   ISSUER,
      audience: AUDIENCE,
    });
    if (
      typeof payload['uid'] !== 'string' ||
      typeof payload['role'] !== 'string' ||
      payload['type'] !== 'refresh'
    ) return null;
    return payload as RefreshTokenPayload & JWTPayload;
  } catch {
    return null;
  }
}

/** Return the access-token TTL for a role (in seconds). */
export function accessTtlForRole(role: UserRole): number {
  return ACCESS_TTL[role];
}
