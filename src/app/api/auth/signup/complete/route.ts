/**
 * POST /api/auth/signup/complete { signupToken, platform?: 'web'|'mobile' }
 * Step 4: single-use activation. Web gets the HTTP-only session cookie;
 * mobile gets { uid, customToken } JSON (secure-store client-side).
 * The token dies with the session row — replays fail closed.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from '@/lib/session-jwt';
import { OtpFlowError, activate } from '@/lib/otp/flow';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  signupToken: z.string().min(10),
  platform: z.enum(['web', 'mobile']).optional(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/auth/signup/complete', 10, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  try {
    const out = await activate({ token: parsed.data.signupToken, platform: parsed.data.platform ?? 'web' });
    if (parsed.data.platform === 'mobile') {
      return NextResponse.json({ uid: out.uid, customToken: out.customToken });
    }
    const res = NextResponse.json({ uid: out.uid });
    res.cookies.set(SESSION_COOKIE, out.sessionCookie ?? '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: SESSION_MAX_AGE_SECONDS,
      path: '/',
    });
    return res;
  } catch (err) {
    if (err instanceof OtpFlowError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'ACTIVATE_FAILED' }, { status: 500 });
  }
}
