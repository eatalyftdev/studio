/**
 * POST /api/auth/signup/verify { phone, code, deviceId? }
 * Step 2: code possession proven here — loginHint IS safe to return now
 * (only the number owner gets this far). Returns the PHONE_VERIFIED
 * signup token for the profile step.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { defaultRegionFromHeaders, parsePhone } from '@/lib/otp/phone';
import { OtpFlowError, verifyCode } from '@/lib/otp/flow';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  phone: z.string().min(4).max(30),
  country: z.string().length(2).optional(),
  code: z.string().regex(/^\d{4,8}$/),
  deviceId: z.string().max(128).optional(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/auth/signup/verify', 10, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;

  try {
    const region = (b.country?.toUpperCase() || defaultRegionFromHeaders(request.headers)) as string;
    const p = await parsePhone(b.phone, region);
    const out = await verifyCode({ phoneDigits: p.digits, code: b.code, ip });
    return NextResponse.json({ signupToken: out.token, loginHint: out.loginHint });
  } catch (err) {
    if (err instanceof OtpFlowError) {
      const res: Record<string, unknown> = { error: err.code, message: err.message };
      if (err.retryAfterSec !== undefined) res.retryAfterSec = err.retryAfterSec;
      return NextResponse.json(res, { status: err.status });
    }
    const msg = (err as Error)?.message ?? '';
    if (msg.startsWith('INVALID_PHONE')) return NextResponse.json({ error: 'INVALID_PHONE' }, { status: 400 });
    return NextResponse.json({ error: 'VERIFY_FAILED' }, { status: 500 });
  }
}
