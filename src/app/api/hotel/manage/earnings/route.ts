/**
 * GET /api/hotel/manage/earnings — paid/payable/pending + payout rows.
 */
import { NextRequest, NextResponse } from 'next/server';
import { handleCors } from '@/lib/api-auth';
import { authedUid, earnings, fail, requireManager } from '@/lib/hotel-manage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const uid = await authedUid(request);
  if (typeof uid !== 'string') return uid;
  try {
    await requireManager(uid);
    return await earnings(uid);
  } catch (err) {
    return fail(err);
  }
}
