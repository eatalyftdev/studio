/**
 * GET /api/locations/neighborhoods?city=<uuid> — enabled neighborhoods (public, cached).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { listNeighborhoods } from '@/lib/locations';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/locations/neighborhoods', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const city = request.nextUrl.searchParams.get('city') || '';
  if (!city) return NextResponse.json({ error: 'MISSING_CITY' }, { status: 400 });
  try {
    return NextResponse.json({ items: await listNeighborhoods(city) });
  } catch (err) {
    return NextResponse.json({ error: 'LOCATIONS_UNAVAILABLE', message: (err as Error)?.message }, { status: 503 });
  }
}
