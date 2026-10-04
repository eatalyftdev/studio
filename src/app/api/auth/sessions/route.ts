/**
 * /api/auth/sessions — per-device session management.
 *
 *   GET    → list this profile's live devices
 *   DELETE → revoke one device  { sessionId }
 *   POST   → log out everywhere  { everywhere: true }
 *
 * "Log out everywhere" is the ONLY path that calls Firebase
 * revokeRefreshTokens() and bulk-revokes rows. Ordinary login and ordinary
 * logout never do — signing in on a new device must leave existing devices
 * signed in.
 */
import { NextRequest, NextResponse } from 'next/server';
import {
  isSessionConfigured,
  verifySession,
  SESSION_COOKIE,
} from '@/lib/session-jwt';
import {
  isDeviceRegistryAvailable,
  listDeviceSessions,
  resolveProfileId,
  revokeAllDeviceSessions,
  revokeDeviceSession,
} from '@/lib/auth/device-sessions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Resolves the caller's profile from the session cookie, or an error response. */
async function authenticate(
  request: NextRequest,
): Promise<{ uid: string; profileId: string; jti?: string } | NextResponse> {
  if (!isSessionConfigured()) {
    return NextResponse.json(
      { error: 'server_misconfigured', code: 'SESSION_JWT_SECRET_UNCONFIGURED' },
      { status: 503 },
    );
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const claims = token ? await verifySession(token) : null;
  if (!claims) {
    return NextResponse.json({ error: 'unauthorized', code: 'INVALID_SESSION' }, { status: 401 });
  }

  const profileId = await resolveProfileId(claims.uid);
  if (!profileId) {
    return NextResponse.json(
      { error: 'not_found', code: 'PROFILE_NOT_FOUND' },
      { status: 404 },
    );
  }

  return { uid: claims.uid, profileId, jti: claims.jti };
}

function isResponse(v: unknown): v is NextResponse {
  return v instanceof NextResponse;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;

  const sessions = await listDeviceSessions(auth.profileId);
  return NextResponse.json({
    ok: true,
    registryAvailable: isDeviceRegistryAvailable(),
    currentSessionId: auth.jti ?? null,
    sessions: sessions.map((s) => ({
      sessionId: s.session_id,
      deviceLabel: s.device_label,
      userAgent: s.user_agent,
      ipAddress: s.ip_address,
      createdAt: s.created_at,
      lastSeenAt: s.last_seen_at,
      isCurrent: s.session_id === auth.jti,
    })),
  });
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;

  let sessionId: string | undefined;
  try {
    const body = await request.json();
    sessionId = typeof body?.sessionId === 'string' ? body.sessionId : undefined;
  } catch {
    /* fall through to the validation error */
  }

  if (!sessionId) {
    return NextResponse.json(
      { error: 'invalid_body', code: 'SESSION_ID_REQUIRED' },
      { status: 400 },
    );
  }

  // Scoped to the caller's own profile in the query, so a sessionId belonging
  // to another user can never be revoked through this endpoint.
  const revoked = await revokeDeviceSession(auth.profileId, sessionId, 'revoked_by_user');

  // Idempotent: revoking an already-revoked or unknown session is a 200.
  return NextResponse.json({ ok: true, revoked });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;

  let everywhere = false;
  try {
    const body = await request.json();
    everywhere = body?.everywhere === true;
  } catch {
    /* default false */
  }

  if (!everywhere) {
    return NextResponse.json(
      { error: 'invalid_body', code: 'EVERYWHERE_REQUIRED' },
      { status: 400 },
    );
  }

  const revokedCount = await revokeAllDeviceSessions(auth.profileId, 'logout_everywhere');

  // Firebase refresh tokens are revoked ONLY here, on explicit request.
  let firebaseRevoked = false;
  try {
    const { adminAuth } = await import('@/lib/firebase/admin');
    await adminAuth.revokeRefreshTokens(auth.uid);
    firebaseRevoked = true;
  } catch (err) {
    console.warn('[/api/auth/sessions] revokeRefreshTokens failed:', (err as Error)?.message);
  }

  // Clear this device's cookie too — "everywhere" includes here.
  const response = NextResponse.json({ ok: true, revokedCount, firebaseRevoked });
  const { buildCookieAttributes } = await import('@/lib/session-jwt');
  const cookie = buildCookieAttributes({ clearing: true });
  response.cookies.set({ ...cookie.options, name: cookie.name, value: '' });
  return response;
}
