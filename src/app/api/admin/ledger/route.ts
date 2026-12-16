export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/ledger?q=&entryType=&limit=100 — platform-wide ledger search
 * over Firestore `transactions` collection. Finance visibility (`transactions`
 * permission).
 */
export const GET = withAdminAuth(async (request: NextRequest) => {
  const p = request.nextUrl.searchParams;
  const q = (p.get('q') || '').trim();
  const entryType = p.get('entryType');
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 100) || 100, 1), 200);

  const { getDb } = await import('@/ai/firebase');
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  let fq: FirebaseFirestore.Query = db.collection('transactions').orderBy('createdAt', 'desc').limit(limit);
  if (q) fq = db.collection('transactions').where('ref', '==', q).limit(limit);
  if (entryType) fq = fq.where('entry_type', '==', entryType);
  const snap = await fq.get();
  return NextResponse.json({
    items: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) })),
    source: 'firestore',
  });
}, 'transactions');
