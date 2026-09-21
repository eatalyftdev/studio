/**
 * GET /api/locations/cities?country=CM — enabled cities (public, cached).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { listCities } from '@/lib/locations';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/locations/cities', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const country = (request.nextUrl.searchParams.get('country') || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return NextResponse.json({ error: 'INVALID_COUNTRY' }, { status: 400 });
  try {
    return NextResponse.json({ items: await listCities(country) });
  } catch (err) {
    return NextResponse.json({ error: 'LOCATIONS_UNAVAILABLE', message: (err as Error)?.message }, { status: 503 });
  }
}
