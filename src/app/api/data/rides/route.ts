/**
 * GET /api/data/rides?id=<rideId>
 * Fetch a single ride document. Used by driver dashboard to poll active ride status.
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

export async function GET(request: NextRequest): Promise<NextResponse> {
  const cookieStore = await cookies();
  const session = await verifySession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session?.uid) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  const rideId = request.nextUrl.searchParams.get('id');
  if (!rideId) {
    return NextResponse.json({ error: 'missing_id' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'database_unavailable' }, { status: 503 });
  }

  try {
    const ride = await getFireDoc(db, 'rides', rideId);
    if (!ride) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }
    return NextResponse.json({ ride });
  } catch (err: any) {
    console.error('[api/data/rides] error:', err?.message);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
}
