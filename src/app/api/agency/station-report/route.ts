export const runtime = "nodejs";
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const dynamic = 'force-dynamic';

/**
 * GET /api/agency/station-report?agencyId=xxx&stationId=xxx&month=YYYY-MM
 *
 * Returns revenue and booking statistics for a station in a given month.
 * Queries the flat `bus` collection (existing ticket convention).
 *
 * month defaults to current month if omitted.
 *
 * Response:
 * {
 *   success: true,
 *   report: {
 *     agencyId, stationId, month,
 *     totalBookings, checkedInCount, cancelledCount,
 *     totalRevenue, agencyRevenue, platformRevenue,
 *     topTrips: [{ tripId, origin, destination, count, revenue }]
 *   }
 * }
 */
export async function GET(request: NextRequest) {
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  const callerUid = tokenResult.decoded.uid;

  const { searchParams } = new URL(request.url);
  const agencyId = searchParams.get('agencyId');
  const stationId = searchParams.get('stationId');
  const monthParam = searchParams.get('month'); // YYYY-MM

  if (!agencyId) {
    return NextResponse.json({ success: false, error: 'agencyId is required' }, { status: 400 });
  }

  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  // Resolve month range
  const now = new Date();
  const monthStr = monthParam || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [year, month] = monthStr.split('-').map(Number);
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 1);

  try {
    // Build query — filter by agencyId, optionally stationId, within month
    let q = db.collection('bus')
      .where('agencyId', '==', agencyId)
      .where('createdAt', '>=', startDate)
      .where('createdAt', '<', endDate);

    if (stationId) {
      q = q.where('stationId', '==', stationId) as typeof q;
    }

    const snap = await q.get();

    let totalRevenue = 0;
    let checkedInCount = 0;
    let cancelledCount = 0;
    const tripMap: Record<string, { origin: string; destination: string; count: number; revenue: number }> = {};

    snap.forEach(doc => {
      const d = doc.data();
      const amount = Number(d.amount || d.price || 0);

      if (d.status === 'cancelled' || d.status === 'refunded') {
        cancelledCount++;
        return;
      }

      totalRevenue += amount;
      if (d.checkedIn) checkedInCount++;

      const tripKey = d.tripId || 'unknown';
      if (!tripMap[tripKey]) {
        tripMap[tripKey] = { origin: d.from || d.origin || '', destination: d.to || d.destination || '', count: 0, revenue: 0 };
      }
      tripMap[tripKey].count++;
      tripMap[tripKey].revenue += amount;
    });

    // Platform takes 10% by convention (matching payment split in attached doc)
    const platformRevenue = Math.round(totalRevenue * 0.1);
    const agencyRevenue = totalRevenue - platformRevenue;

    const topTrips = Object.entries(tripMap)
      .map(([tripId, v]) => ({ tripId, ...v }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    const report = {
      agencyId,
      stationId: stationId || null,
      month: monthStr,
      totalBookings: snap.size - cancelledCount,
      checkedInCount,
      cancelledCount,
      totalRevenue,
      agencyRevenue,
      platformRevenue,
      topTrips,
    };

    logger.info('station-report: success', { userId: callerUid, extra: { agencyId, stationId, month: monthStr } });

    return NextResponse.json({ success: true, report });
  } catch (err: any) {
    logger.error('station-report: failed', { extra: { err: err.message } });
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
