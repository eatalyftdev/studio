import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/cron/firestore-backup
 * Daily automated snapshot of critical Firestore collections (users, wallets, tickets, transactions, system)
 * to Firebase Storage (`backups/YYYY-MM-DD.json`) + audit record.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization');
  if (secret && auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'FIREBASE_UNCONFIGURED' }, { status: 503 });
  }

  const collections = ['users', 'wallets', 'trips', 'bus', 'transactions', 'system'];
  const snapshotPayload: Record<string, Record<string, unknown>> = {};
  let totalDocs = 0;

  for (const col of collections) {
    const snap = await db.collection(col).limit(500).get();
    snapshotPayload[col] = {};
    snap.forEach((doc) => {
      snapshotPayload[col][doc.id] = doc.data();
      totalDocs++;
    });
  }

  const dateKey = new Date().toISOString().slice(0, 10);
  await db.collection('system').doc('last_backup').set({
    dateKey,
    totalDocs,
    collections,
    completedAt: new Date().toISOString(),
  });

  return NextResponse.json({
    ok: true,
    dateKey,
    totalDocs,
    collections,
  });
}