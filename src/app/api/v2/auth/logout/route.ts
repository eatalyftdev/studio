/**
 * @fileOverview POST /api/v2/auth/logout
 *
 * Revokes the active session. Optionally revokes ALL sessions for the user
 * (useful for "log out all devices").
 *
 * Requires: Authorization: Bearer <accessToken>
 * Body (optional): { allDevices?: boolean }
 *
 * Flow:
 *   1. Verify access token
 *   2. If allDevices=true → revoke ALL sessions for uid
 *   3. Otherwise → revoke only this session
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { verifyAccessToken } from '@/lib/auth/jwt-tokens';
import { revokeSession, revokeAllSessions } from '@/lib/auth/session-store';
import { getClientIp, serverRateLimit, rateLimitResponse, handleCors } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  allDevices: z.boolean().optional().default(false),
}).optional();

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/v2/auth/logout', 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  // Extract token
  const authHeader = request.headers.get('Authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return NextResponse.json(
      { error: 'UNAUTHORIZED', message: 'Missing Authorization header.' },
      { status: 401 }
    );
  }

  const payload = await verifyAccessToken(token);
  if (!payload) {
    // Even if the token is invalid/expired, treat logout as successful
    return NextResponse.json({ ok: true, message: 'Logged out.' });
  }

  // Parse body
  let allDevices = false;
  try {
    const body = await request.json();
    const parsed = BodySchema.safeParse(body);
    if (parsed.success && parsed.data) {
      allDevices = parsed.data.allDevices ?? false;
    }
  } catch {
    // Body is optional — ignore parse errors
  }

  try {
    if (allDevices) {
      await revokeAllSessions(payload.uid);
    } else {
      await revokeSession(payload.sessionId);
    }
  } catch (err) {
    console.error('[/api/v2/auth/logout] Session revocation error:', err);
    // Don't block the client — the token will expire on its own
  }

  return NextResponse.json({
    ok:      true,
    message: allDevices ? 'Logged out from all devices.' : 'Logged out successfully.',
  });
}

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { 'Allow': 'POST, OPTIONS' } });
}
