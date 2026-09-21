/**
 * Manager bookings + earnings (Phase 5).
 *   GET  /api/hotel/manage/bookings?propertyId= — reservations
 *   POST /api/hotel/manage/bookings { bookingId, action: check_in|check_out|complete|cancel }
 *   GET  /api/hotel/manage/earnings — paid/payable/pending + rows
 */
import { NextRequest, NextResponse } from 'next/server';
import { handleCors } from '@/lib/api-auth';
import { authedUid, earnings, fail, limited, managerBookings, readJson, requireManager, stayAction } from '@/lib/hotel-manage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const uid = await authedUid(request);
  if (typeof uid !== 'string') return uid;
  try {
    await requireManager(uid);
    if (request.nextUrl.pathname.endsWith('/earnings')) return await earnings(uid);
    return await managerBookings(uid, request.nextUrl.searchParams.get('propertyId'));
  } catch (err) {
    return fail(err);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const blocked = limited(request, '/api/hotel/manage/bookings');
  if (blocked) return blocked;
  const uid = await authedUid(request);
  if (typeof uid !== 'string') return uid;
  try {
    await requireManager(uid);
    const body = await readJson(request);
    if (!body.ok) return body.res;
    return await stayAction(uid, body.body);
  } catch (err) {
    return fail(err);
  }
}
