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

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status');

  let q = db.collection('shop_orders').where('shopId', '==', uid).orderBy('createdAt', 'desc').limit(100);
  if (status) q = q.where('status', '==', status) as any;

  const snap = await q.get();
  const orders = snap.docs.map(d => ({ id: d.id, ...d.data() }));

  return NextResponse.json({ orders });
}

export async function PATCH(req: NextRequest) {
  const uid = await getShopUid(req);
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB unavailable' }, { status: 503 });

  const { id, status } = await req.json();
  if (!id || !status) return NextResponse.json({ error: 'id and status required' }, { status: 400 });

  const validStatuses = ['pending', 'confirmed', 'processing', 'ready', 'completed', 'cancelled'];
  if (!validStatuses.includes(status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 });

  const ref = db.collection('shop_orders').doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.shopId !== uid) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await ref.update({ status, updatedAt: new Date().toISOString() });
  return NextResponse.json({ success: true });
}
