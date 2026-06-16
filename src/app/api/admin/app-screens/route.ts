import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAuth(async (req: NextRequest) => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  const app = req.nextUrl.searchParams.get('app') ?? 'user';
  const snap = await db
    .collection('app_screen_config')
    .where('app', '==', app)
    .orderBy('sortOrder')
    .get();

  const screens = snap.docs
    .filter((d) => d.id !== '_init')
    .map((d) => ({ id: d.id, ...d.data() }));

  return NextResponse.json({ screens });
}, { requireRole: 'admin' });

export const PATCH = withAuth(async (req: NextRequest, decoded) => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  let body: any = {};
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const { app, screenKey, label, isVisible, sortOrder, icon } = body;
  if (!app || !screenKey) {
    return NextResponse.json({ error: 'app and screenKey are required' }, { status: 400 });
  }

  const docId  = `${app}_${screenKey}`;
  await db.collection('app_screen_config').doc(docId).set({
    app,
    screenKey,
    label:      label      ?? screenKey,
    isVisible:  isVisible  ?? true,
    sortOrder:  sortOrder  ?? 0,
    icon:       icon       ?? '',
    updatedBy:  decoded.uid,
    updatedAt:  FieldValue.serverTimestamp(),
  }, { merge: true });

  return NextResponse.json({ success: true, id: docId });
}, { requireRole: 'admin' });

export const POST = withAuth(async (req: NextRequest, decoded) => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  let body: any[] = [];
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  if (!Array.isArray(body)) {
    return NextResponse.json({ error: 'Expected array of screen updates' }, { status: 400 });
  }

  const batch = db.batch();
  body.forEach(({ app, screenKey, sortOrder, isVisible, label, icon }) => {
    if (!app || !screenKey) return;
    const ref = db.collection('app_screen_config').doc(`${app}_${screenKey}`);
    batch.set(ref, {
      app, screenKey,
      label:     label     ?? screenKey,
      isVisible: isVisible ?? true,
      sortOrder: sortOrder ?? 0,
      icon:      icon      ?? '',
      updatedBy: decoded.uid,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });
  await batch.commit();

  return NextResponse.json({ success: true, updated: body.length });
}, { requireRole: 'admin' });
