/**
 * GET /api/locations/countries — enabled countries (public, cached).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { listCountries } from '@/lib/locations';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/locations/countries', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  try {
    return NextResponse.json({ items: await listCountries() });
  } catch (err) {
    return NextResponse.json({ error: 'LOCATIONS_UNAVAILABLE', message: (err as Error)?.message }, { status: 503 });
  }
}
