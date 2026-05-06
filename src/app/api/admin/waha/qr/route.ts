/**
 * @fileOverview GET /api/admin/waha/qr — DEPRECATED
 * WAHA gateway has been retired. Meta Cloud API does not use QR pairing.
 */
import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  return NextResponse.json({ error: 'WAHA_RETIRED', message: 'Meta Cloud API does not require QR pairing.' }, { status: 410 });
}
