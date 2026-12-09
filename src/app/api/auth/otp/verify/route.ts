/**
 * POST /api/auth/otp/verify { phone, code } — single-use check.
 * Success records a `verified_phones` receipt the app can reference at signup.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { normalizePhone, verifyOtp } from '@/lib/otp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/auth/otp/verify', 5, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = z.object({ phone: z.string().min(8).max(20), code: z.string().regex(/^\d{6}$/) }).safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const result = await verifyOtp(normalizePhone(parsed.data.phone), parsed.data.code,ip);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ verified:true,phone:normalizePhone(parsed.data.phone),signupToken:result.signupToken,loginHint:result.loginHint });
}
