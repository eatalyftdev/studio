/**
 * @fileOverview GET /api/admin/waha/status — DEPRECATED
 * WAHA gateway has been retired. Use /api/admin/whatsapp/meta-status instead.
 */
import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  return NextResponse.json({ error: 'WAHA_RETIRED', replacedBy: '/api/admin/whatsapp/meta-status' }, { status: 410 });
}
