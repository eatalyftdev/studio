/**
 * POST /api/auth/signup/profile { signupToken, fullName, email?, dob?,
 * country, city, secret?, terms, referralCode? }
 * Step 3: advances PHONE_VERIFIED → PROFILE_COMPLETE, returns the final
 * single-use token for activation.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { OtpFlowError, submitProfile } from '@/lib/otp/flow';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/auth/signup/profile', 20, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  try {
    const out = await submitProfile((raw ?? {}) as never);
    return NextResponse.json({ signupToken: out.token });
  } catch (err) {
    if (err instanceof OtpFlowError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'PROFILE_FAILED' }, { status: 500 });
  }
}
