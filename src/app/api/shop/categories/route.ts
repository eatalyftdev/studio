import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { adminAuth } from '@/lib/firebase/admin';
import { verifySession } from '@/lib/session-jwt';
import { SESSION_COOKIE } from '@/lib/session-jwt';
import { cookies } from 'next/headers';
import { FieldValue } from 'firebase-admin/firestore';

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

  const snap = await db.collection('shop_categories').where('shopId', '==', uid).orderBy('createdAt', 'asc').get();
  const categories = snap.docs.map(d => ({ id: d.id, ...d.data() }));

  return NextResponse.json({ categories });
}

export async function POST(req: NextRequest) {
  const uid = await getShopUid(req);
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB unavailable' }, { status: 503 });

  const { name, description, imageUrl } = await req.json();
  if (!name) return NextResponse.json({ error: 'name required' }, { status: 400 });

  const ref = await db.collection('shop_categories').add({
    shopId: uid,
    name,
    description: description || '',
    imageUrl: imageUrl || '',
    productCount: 0,
    createdAt: FieldValue.serverTimestamp(),
  });

  return NextResponse.json({ success: true, id: ref.id }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const uid = await getShopUid(req);
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB unavailable' }, { status: 503 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

  const ref = db.collection('shop_categories').doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.shopId !== uid) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await ref.delete();
  return NextResponse.json({ success: true });
}
