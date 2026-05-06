/**
 * @fileOverview GET /api/admin/waha/check — DEPRECATED
 * WAHA gateway has been retired. Meta Cloud API does not expose a "check number" endpoint.
 */
import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  return NextResponse.json({ error: 'WAHA_RETIRED', message: 'Number checking is no longer available via WAHA.' }, { status: 410 });
}
