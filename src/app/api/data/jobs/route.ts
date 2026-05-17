/**
 * GET /api/data/jobs
 * Returns active handyman_jobs for the authenticated handyman.
 * Filters: status in [requested, accepted, in_progress], ordered by scheduledAt asc.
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
    const jobs = await queryFireCollection(
      db,
      'handyman_jobs',
      [
        { field: 'handymanId', op: '==', value: session.uid },
        { field: 'status', op: 'in', value: ['requested', 'accepted', 'in_progress'] },
      ],
      { orderByField: 'scheduledAt', orderDir: 'asc', limitCount: 10 },
    );
    return NextResponse.json({ jobs });
  } catch (err: any) {
    console.error('[api/data/jobs] error:', err?.message);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
}
