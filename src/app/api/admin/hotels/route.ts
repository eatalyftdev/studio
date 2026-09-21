/**
 * Admin hotels index (Phase 5) — see src/lib/admin-hotels.ts.
 */
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    resources: [
      '/api/admin/hotels/properties',
      '/api/admin/hotels/bookings',
      '/api/admin/hotels/payouts',
      '/api/admin/hotels/reviews',
    ],
  });
}
