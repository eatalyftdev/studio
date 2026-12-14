/**
 * POST /api/auth/signup/phone { phone, country?, deviceId?, turnstileToken?, lang? }
 * Step 1: parse E.164 (libphonenumber, default region from geo headers),
 * run the abuse gates, send the WhatsApp code. Response is enumeration-safe:
 * NO loginHint here (verify step proves number ownership first).
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { defaultRegionFromHeaders, parsePhone } from '@/lib/otp/phone';
import { OtpFlowError, requestCode } from '@/lib/otp/flow';
import { otpChannelSender } from '@/lib/otp/channels';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  phone: z.string().min(4).max(30),
  country: z.string().length(2).optional(),
  deviceId: z.string().max(128).optional(),
  turnstileToken: z.string().max(2048).optional(),
  lang: z.enum(['en', 'fr']).optional(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/auth/signup/phone', 10, 60_000);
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
    const out = await requestCode(otpChannelSender, {
      phoneDigits: p.digits,
      country: p.country || region,
      callingCode: p.callingCode,
      ip,
      deviceId: b.deviceId ?? null,
      lang: b.lang ?? (region === 'CM' ? 'fr' : 'en'),
      turnstileToken: b.turnstileToken,
    });
    // Enumeration-safe: identical shape for new and registered numbers.
    return NextResponse.json({ masked: out.masked, retryAfterSec: out.retryAfterSec });
  } catch (err) {
    if (err instanceof OtpFlowError) {
      const res: Record<string, unknown> = { error: err.code, message: err.message };
      if (err.retryAfterSec !== undefined) res.retryAfterSec = err.retryAfterSec;
      return NextResponse.json(res, { status: err.status });
    }
    const msg = (err as Error)?.message ?? '';
    if (msg.startsWith('INVALID_PHONE')) return NextResponse.json({ error: 'INVALID_PHONE' }, { status: 400 });
    if (msg.startsWith('PHONE_LIB_MISSING')) return NextResponse.json({ error: 'SERVER_ERROR' }, { status: 500 });
    console.error('[signup/phone] failed:', err);
    return NextResponse.json({ error: 'REQUEST_FAILED', message: 'We could not send the WhatsApp verification code right now. Please verify your number or try again shortly.' }, { status: 503 });
  }
}
