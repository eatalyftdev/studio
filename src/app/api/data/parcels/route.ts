/**
 * GET /api/data/parcels
 * Returns delivered parcels for the authenticated delivery agent.
 *
 * Auth: __eatalyft_session cookie.
 */

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { queryFireCollection } from '@/lib/fire-data';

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

  try {
    const parcels = await queryFireCollection(
      db,
      'parcels',
      [
        { field: 'agentId', op: '==', value: session.uid },
        { field: 'status', op: '==', value: 'delivered' },
      ],
    );
    return NextResponse.json({ parcels });
  } catch (err: any) {
    console.error('[api/data/parcels] error:', err?.message);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
}
