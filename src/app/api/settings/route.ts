import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';

export async function GET(_req: NextRequest) {
  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ success: false, error: 'Firestore not configured' }, { status: 503 });
    const snap = await db.collection('system').doc('app_settings').get();
    const flat: Record<string, unknown> = {};
    if (snap.exists) {
      const data = snap.data() as Record<string, unknown> | undefined;
      for (const [key, value] of Object.entries(data ?? {})) {
        flat[key] = value;
      }
    }
    return NextResponse.json({ success: true, settings: flat });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ success: false, error: 'Firestore not configured' }, { status: 503 });
    const body = await req.json();
    const { key, value, description } = body;
    if (!key) return NextResponse.json({ error: 'key is required' }, { status: 400 });
    await db.collection('system').doc('app_settings').set({ [key]: value, ...(description ? { [`description_${key}`]: description } : {}) }, { merge: true });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
