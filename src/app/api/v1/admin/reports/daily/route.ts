/**
 * GET /api/v1/admin/reports/daily?date=YYYY-MM-DD
 * Phase 1 stub.
 * @security Bearer JARVIS_SERVICE_KEY  (admin role enforced)
 */
import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisStub } from '@/lib/jarvis-stub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  if (a.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'admin role required' }, { status: 403 });
  }
  const date = new URL(req.url).searchParams.get('date') || new Date().toISOString().slice(0, 10);
  return jarvisStub({ intent: 'ADMIN_DAILY_REPORT', received: { date } });
}
