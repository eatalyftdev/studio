import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { adminAuth } from '@/lib/firebase/admin';
import { verifySession } from '@/lib/session-jwt';
import { SESSION_COOKIE } from '@/lib/session-jwt';
import { cookies } from 'next/headers';

async function getShopUid(req: NextRequest): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const cookieVal = cookieStore.get(SESSION_COOKIE)?.value;
    const session = await verifySession(cookieVal);
    if (session?.uid) return session.uid;
    const auth = req.headers.get('authorization') || '';
    if (auth.startsWith('Bearer ')) {
      const decoded = await adminAuth.verifyIdToken(auth.replace('Bearer ', ''));
      return decoded.uid;
    }
  } catch {}
  return null;
}

export async function GET(req: NextRequest) {
  const uid = await getShopUid(req);
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB unavailable' }, { status: 503 });

  const walletDoc = await db.collection('wallets').doc(uid).get();
  const wallet = walletDoc.exists ? walletDoc.data() : { balance: 0, currency: 'XAF', role: 'shop' };

  const txSnap = await db.collection('wallets').doc(uid).collection('transactions').orderBy('createdAt', 'desc').limit(30).get();
  const transactions = txSnap.docs.map(d => ({ id: d.id, ...d.data() }));

  return NextResponse.json({ wallet, transactions });
}
