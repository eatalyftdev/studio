/**
 * Manager console index (Phase 5) — see src/lib/hotel-manage.ts.
 *   GET  /api/hotel/manage/properties | /api/hotel/manage/rooms?propertyId=
 *   POST /api/hotel/manage/properties | /rooms | /rates | /availability
 *   GET  /api/hotel/manage/bookings | /api/hotel/manage/earnings
 */
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    resources: [
      '/api/hotel/manage/properties',
      '/api/hotel/manage/rooms?propertyId=',
      '/api/hotel/manage/rates',
      '/api/hotel/manage/availability',
      '/api/hotel/manage/bookings',
      '/api/hotel/manage/earnings',
    ],
  });
}
