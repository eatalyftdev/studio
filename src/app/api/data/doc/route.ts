/**
 * GET /api/data/doc?col=<collection>&id=<docId>
 * Generic single-document fetcher for any Firestore collection.
 * Used by dashboards to poll a single document (e.g. current job status).
 *
 * Auth: __eatalyft_session cookie.
 */

import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { getFireDoc } from '@/lib/fire-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Collections accessible via this generic endpoint. */
const ALLOWED_COLLECTIONS = new Set([
  'rides', 'parcels', 'food_orders', 'handyman_jobs',
  'nanny_jobs', 'trips', 'bus_bookings', 'hotel_bookings',
]);

export async function GET(request: NextRequest): Promise<NextResponse> {
  const cookieStore = await cookies();
  const session = await verifySession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session?.uid) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  const col = request.nextUrl.searchParams.get('col');
  const id  = request.nextUrl.searchParams.get('id');

  if (!col || !id) {
    return NextResponse.json({ error: 'missing_params' }, { status: 400 });
  }
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return NextResponse.json({ error: 'forbidden_collection' }, { status: 403 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'database_unavailable' }, { status: 503 });
  }

  try {
    const doc = await getFireDoc(db, col, id);
    return NextResponse.json({ doc });
  } catch (err: any) {
    console.error('[api/data/doc] error:', err?.message);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
}
