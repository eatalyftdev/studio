/**
 * GET /api/data/requests
 * Returns pending dispatch requests for the authenticated partner.
 *
 * For role=driver : driver_requests where driverId==uid AND status==pending,
 *                   with the ride manifest joined server-side.
 * For role=agent  : parcels where status==requested (up to 20)
 *                   + food_orders where status==ready (up to 10)
 *
 * Auth: __eatalyft_session cookie.
 */

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { queryFireCollection, getFireDoc } from '@/lib/fire-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const cookieStore = await cookies();
  const session = await verifySession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session?.uid) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'database_unavailable' }, { status: 503 });
  }

  const role = session.role ?? '';

  try {
    // ── Driver: pending driver_requests with embedded ride manifest ──────────
    if (role === 'driver') {
      const requests = await queryFireCollection(
        db,
        'driver_requests',
        [
          { field: 'driverId', op: '==', value: session.uid },
          { field: 'status',   op: '==', value: 'pending' },
        ],
        { orderByField: 'createdAt', orderDir: 'desc', limitCount: 1 },
      );

      // Join ride manifest for each request
      const enriched = await Promise.all(
        requests.map(async (req) => {
          if (!req.rideId) return { ...req, ride: null };
          const ride = await getFireDoc(db, 'rides', req.rideId).catch(() => null);
          return { ...req, ride };
        }),
      );

      return NextResponse.json({ requests: enriched });
    }

    // ── Agent: available parcels + food orders ────────────────────────────────
    if (role === 'agent' || role === 'delivery_agent') {
      const [parcels, foodOrders] = await Promise.all([
        queryFireCollection(
          db,
          'parcels',
          [{ field: 'status', op: '==', value: 'requested' }],
          { orderByField: 'createdAt', orderDir: 'asc', limitCount: 20 },
        ),
        queryFireCollection(
          db,
          'food_orders',
          [{ field: 'status', op: '==', value: 'ready' }],
          { orderByField: 'orderDate', orderDir: 'asc', limitCount: 10 },
        ),
      ]);

      const requests = [
        ...parcels.map(p => ({ ...p, orderType: 'parcel' })),
        ...foodOrders.map(f => ({ ...f, orderType: 'food' })),
      ];

      return NextResponse.json({ requests });
    }

    return NextResponse.json({ requests: [] });
  } catch (err: any) {
    console.error('[api/data/requests] error:', err?.message);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
}
