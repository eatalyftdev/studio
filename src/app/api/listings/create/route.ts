/**
 * POST /api/listings/create — RETIRED (410).
 * Canonical create endpoint is POST /api/listings (same body). This stub
 * exists so old clients fail loudly with a pointer instead of silently.
 */
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(): Promise<NextResponse> {
  return NextResponse.json(
    { error: 'GONE', message: 'Use POST /api/listings with the same body.' },
    { status: 410 },
  );
}
