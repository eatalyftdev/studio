/**
 * @fileOverview POST /api/v2/auth/refresh
 *
 * Issues a new access token (and rotates the refresh token) for a valid session.
 *
 * Body: { refreshToken: string }
 *
 * Flow:
 *   1. Verify refresh token signature + expiry
 *   2. Load session from auth_sessions
 *   3. Validate: not revoked, not expired, refreshToken matches stored value
 *   4. Mint new access token + new refresh token
 *   5. Rotate: update auth_sessions with new refresh token + new expiry
 *   6. Return { accessToken, refreshToken, expiresIn }
 *
 * Security: Token rotation means each refresh token is single-use.
 * If a stolen refresh token is replayed after the legitimate client has
 * already rotated it, the session will have a mismatched stored token
 * and the request will be rejected.
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { verifyRefreshToken, signAccessToken, signRefreshToken } from '@/lib/auth/jwt-tokens';
import { validateSession, rotateRefreshToken, hashRefreshToken } from '@/lib/auth/session-store';
import { ACCESS_TTL } from '@/lib/auth/types';
import type { UserRole } from '@/lib/auth/types';
import { getClientIp, serverRateLimit, rateLimitResponse, handleCors } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  refreshToken: z.string().min(1),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/v2/auth/refresh', 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'refreshToken is required.' },
      { status: 400 }
    );
  }

  const { refreshToken } = parsed.data;

  // 1. Verify JWT signature + expiry
  const tokenPayload = await verifyRefreshToken(refreshToken);
  if (!tokenPayload) {
    return NextResponse.json(
      { error: 'INVALID_TOKEN', message: 'Refresh token is invalid or expired.' },
      { status: 401 }
    );
  }

  const { uid, role, sessionId } = tokenPayload;

  // 2. Load + validate session from Firestore
  const session = await validateSession(sessionId);
  if (!session) {
    return NextResponse.json(
      { error: 'SESSION_EXPIRED', message: 'Session not found or expired. Please log in again.' },
      { status: 401 }
    );
  }

  // 3. Validate refresh token matches stored value (rotation check)
  if (session.refreshToken !== hashRefreshToken(refreshToken)) {
    return NextResponse.json(
      { error: 'TOKEN_REUSE', message: 'Refresh token reuse detected. Session revoked for security.' },
      { status: 401 }
    );
  }

  // 4. Mint new token pair
  const userRole = role as UserRole;

  const [newAccessToken, newRefreshToken] = await Promise.all([
    signAccessToken({ uid, role: userRole, sessionId }),
    signRefreshToken({ uid, role: userRole, sessionId }),
  ]);

  // 5. Rotate refresh token in Firestore
  await rotateRefreshToken(sessionId, newRefreshToken);

  // 6. Return new pair
  return NextResponse.json({
    accessToken:  newAccessToken,
    refreshToken: newRefreshToken,
    expiresIn:    ACCESS_TTL[userRole],
    role:         userRole,
    uid,
  });
}

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { 'Allow': 'POST, OPTIONS' } });
}
