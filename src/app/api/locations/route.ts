/**
 * GET /api/locations — registry index (public).
 * Sub-resources: /api/locations/countries, /cities?country=CM,
 * /api/locations/neighborhoods?city=<uuid>.
 */
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    resources: ['/api/locations/countries', '/api/locations/cities?country=CM', '/api/locations/neighborhoods?city=<uuid>'],
  });
}
