export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/ledger?q=&entryType=&limit=100 — platform-wide ledger search
 * over Supabase ledger_entries (reference search, type filter). Finance
 * visibility (`transactions` permission); RLS mirrors it via is_finance_role.
 * Falls back to Firestore `transactions` when Supabase is unavailable.
 */
export const GET = withAdminAuth(async (request: NextRequest) => {
  const p = request.nextUrl.searchParams;
  const q = (p.get('q') || '').trim();
  const entryType = p.get('entryType');
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 100) || 100, 1), 200);

  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const sb = getAdminClient();
    if (sb) {
      let query = sb
        .from('ledger_entries')
        .select('id,transaction_id,account_id,direction,amount_minor,currency,balance_after,reference,entry_type,metadata,created_at')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (q) query = query.ilike('reference', `%${q.slice(0, 64)}%`);
      if (entryType) query = query.eq('entry_type', entryType);
      const { data, error } = await query;
      if (!error) return NextResponse.json({ items: data ?? [], source: 'supabase-ledger' });
    }
  } catch { /* fall through to Firestore */ }

  const { getDb } = await import('@/ai/firebase');
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  let fq: FirebaseFirestore.Query = db.collection('transactions').orderBy('createdAt', 'desc').limit(limit);
  if (q) fq = db.collection('transactions').where('ref', '==', q).limit(limit);
  const snap = await fq.get();
  return NextResponse.json({
    items: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) })),
    source: 'firestore',
  });
}, 'transactions');
