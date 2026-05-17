/**
 * GET /api/data/wallet
 * Returns the wallet document for the authenticated user.
 * Checks Firestore `wallets` collection (keyed by uid).
 *
 * Auth: __eatalyft_session cookie.
 */

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { getFireDoc } from '@/lib/fire-data';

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
    const wallet = await getFireDoc(db, 'wallets', session.uid);
    return NextResponse.json({ wallet: wallet ?? { balance: 0, points: 0 } });
  } catch (err: any) {
    console.error('[api/data/wallet] error:', err?.message);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
}
