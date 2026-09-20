/**
 * GET /api/kyc/status — current verification state for the signed-in user.
 * Raw provider strings never leave the server; only internal statuses.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getKycStatus } from '@/lib/kyc/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/kyc/status', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  try {
    const status = await getKycStatus(tokenResult.decoded.uid);
    return NextResponse.json(status);
  } catch {
    return NextResponse.json({ error: 'KYC_STATUS_FAILED' }, { status: 500 });
  }
}
