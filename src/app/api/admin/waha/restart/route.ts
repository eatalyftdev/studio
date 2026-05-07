/**
 * @fileOverview POST /api/admin/waha/restart — DEPRECATED
 * WAHA gateway has been retired. No restart mechanism needed for Meta Cloud API.
 */
import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST() {
  return NextResponse.json({ error: 'WAHA_RETIRED', message: 'Meta Cloud API does not require a session restart.' }, { status: 410 });
}
