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

  const shopDoc = await db.collection('shops').doc(uid).get();
  if (!shopDoc.exists) return NextResponse.json({ error: 'Shop not found' }, { status: 404 });

  const walletDoc = await db.collection('wallets').doc(uid).get();
  const wallet = walletDoc.exists ? walletDoc.data() : { balance: 0 };

  return NextResponse.json({
    shop: { id: shopDoc.id, ...shopDoc.data() },
    wallet,
  });
}

export async function PATCH(req: NextRequest) {
  const uid = await getShopUid(req);
  if (!uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB unavailable' }, { status: 503 });

  const body = await req.json();
  const allowedFields = ['shopName', 'description', 'openHours', 'address', 'city', 'phoneNumber', 'logoUrl', 'bannerUrl', 'socialLinks'];
  const updates: Record<string, any> = {};
  for (const field of allowedFields) {
    if (body[field] !== undefined) updates[field] = body[field];
  }
  updates.updatedAt = new Date().toISOString();

  await db.collection('shops').doc(uid).update(updates);
  return NextResponse.json({ success: true });
}
