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

  const snap = await db.collection('shop_products').where('shopId', '==', uid).orderBy('createdAt', 'desc').get();
  const products = snap.docs.map(d => ({ id: d.id, ...d.data() }));

  return NextResponse.json({ products });
}

export async function POST(req: NextRequest) {
  const uid = await getShopUid(req);
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB unavailable' }, { status: 503 });

  const body = await req.json();
  const { name, description, price, imageUrl, categoryId, category, inStock } = body;

  if (!name || !price) return NextResponse.json({ error: 'name and price required' }, { status: 400 });

  const docRef = await db.collection('shop_products').add({
    shopId: uid,
    name,
    description: description || '',
    price: Number(price),
    imageUrl: imageUrl || '',
    categoryId: categoryId || '',
    category: category || 'Other',
    inStock: inStock !== false,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return NextResponse.json({ success: true, id: docRef.id }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const uid = await getShopUid(req);
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB unavailable' }, { status: 503 });

  const body = await req.json();
  const { id, ...updates } = body;
  if (!id) return NextResponse.json({ error: 'Product id required' }, { status: 400 });

  const ref = db.collection('shop_products').doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.shopId !== uid) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  updates.updatedAt = FieldValue.serverTimestamp();
  await ref.update(updates);
  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const uid = await getShopUid(req);
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB unavailable' }, { status: 503 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Product id required' }, { status: 400 });

  const ref = db.collection('shop_products').doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.shopId !== uid) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await ref.delete();
  return NextResponse.json({ success: true });
}
