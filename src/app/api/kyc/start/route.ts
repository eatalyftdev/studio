/**
 * POST /api/kyc/start — open (or resume) a verification session.
 * Body: { tier?: 1|2, callback?: string }. Authenticated + rate-limited.
 * Returns the hosted "Eatalyft Identity Verification" URL (provider unnamed).
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { KycError, startVerification } from '@/lib/kyc/service';
import { kycLogError } from '@/lib/kyc/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  tier: z.union([z.literal(1), z.literal(2)]).optional(),
  callback: z.string().url().max(500).optional(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/kyc/start', 10, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  let raw: unknown = {};
  try {
    raw = await request.json();
  } catch {
    // empty body → defaults
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected { tier?: 1|2, callback?: url }.' }, { status: 400 });
  }

  try {
    const result = await startVerification(tokenResult.decoded.uid, parsed.data.tier ?? 1, {
      callback: parsed.data.callback,
    });
    return NextResponse.json({ alreadyVerified: result.alreadyVerified, url: result.url || null });
  } catch (err) {
    if (err instanceof KycError) {
      const referenceId = kycLogError({ route: '/api/kyc/start', step: 'startVerification', errorClass: err.name, code: err.code });
      return NextResponse.json({ error: err.code, message: err.message, referenceId }, { status: err.status });
    }
    const referenceId = kycLogError({ route: '/api/kyc/start', step: 'startVerification', errorClass: (err as Error)?.constructor?.name ?? 'Error' });
    return NextResponse.json({ error: 'KYC_START_FAILED', referenceId }, { status: 500 });
  }
}
