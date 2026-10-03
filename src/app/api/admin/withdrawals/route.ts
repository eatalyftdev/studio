export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { withAdminAuth } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/withdrawals?status=&q=&limit=100 — approval queue.
 * Status filter + reference search. Auth: `payouts` permission.
 */
export const GET = withAdminAuth(async (request: NextRequest) => {
  const p = request.nextUrl.searchParams;
  const status = p.get('status');
  const q = (p.get('q') || '').trim();
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 100) || 100, 1), 200);

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  let query: FirebaseFirestore.Query = db.collection('withdrawals').orderBy('createdAt', 'desc').limit(limit + 50);
  if (status && ['requested', 'pending_approval', 'processing', 'completed', 'failed', 'reversed', 'cancelled'].includes(status)) {
    query = db.collection('withdrawals').where('status', '==', status).orderBy('createdAt', 'desc').limit(limit + 50);
  }
  const snap = await query.get();
  let items: Array<Record<string, unknown>> = snap.docs.map((d) => ({ reference: d.id, ...(d.data() as Record<string, unknown>) }));
  if (q) {
    const needle = q.toLowerCase();
    items = items.filter((w) =>
      String(w.reference || '').toLowerCase().includes(needle) ||
      String(w.providerReference || '').toLowerCase().includes(needle) ||
      String(w.userId || '').toLowerCase().includes(needle)
    );
  }
  return NextResponse.json({ items: items.slice(0, limit) });
}, 'payouts');
