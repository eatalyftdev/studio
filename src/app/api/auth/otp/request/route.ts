/**
 * POST /api/auth/otp/request { phone } — send a 6-digit WhatsApp OTP.
 * Public (pre-auth), tight rate limits. No user account required.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { normalizePhone, requestOtp } from '@/lib/otp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/auth/otp/request', 5, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = z.object({ phone: z.string().min(8).max(20), channel: z.enum(['whatsapp','sms']).optional() }).safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const result = await requestOtp(normalizePhone(parsed.data.phone),ip,parsed.data.channel ?? 'whatsapp');
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ sent: true, masked:result.masked, retryAfterSec:result.retryAfterSec });
}
