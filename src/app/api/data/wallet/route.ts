import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { getFireDoc } from '@/lib/fire-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  let uid: string | undefined;

  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const authRes = await verifyToken(request);
    if (!('error' in authRes)) {
      uid = authRes.decoded.uid;
    }
  }

  if (!uid) {
    const cookieStore = await cookies();
    const session = await verifySession(cookieStore.get(SESSION_COOKIE)?.value);
    uid = session?.uid;
  }

  if (!uid) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'database_unavailable' }, { status: 503 });
  }

  try {
    const wallet = await getFireDoc(db, 'wallets', uid);
    return NextResponse.json({ wallet: wallet ?? { balance: 0, points: 0, currency: 'XAF' } });
  } catch (err: any) {
    console.error('[api/data/wallet] error:', err?.message);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
}