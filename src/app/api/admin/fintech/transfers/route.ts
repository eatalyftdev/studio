/**
 * Fintech readers (Phase 3) — all Firestore `transactions`, new shapes only.
 *
 *   GET /api/admin/fintech/transfers?kind=transfer|refund&limit=100
 *       kind=transfer → types [wallet_transfer, transfer, topup, fx_convert]
 *       kind=refund   → types [refund, wallet_refund, fx_refund]
 *   GET /api/admin/fintech/reconciliation?days=7
 *       Bounded scan (≤1000 docs): totals + counts grouped by type.
 *
 * Auth: `transactions` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KINDS: Record<string, string[]> = {
  transfer: ['wallet_transfer', 'transfer', 'topup', 'fx_convert', 'fx_credit'],
  refund: ['refund', 'wallet_refund', 'fx_refund'],
};

function serialize(d: QueryDocumentSnapshot) {
  const v = d.data();
  return {
    id: d.id,
    type: v.type ?? null,
    userId: v.userId ?? v.uid ?? null,
    amount: v.amount ?? v.amountMinor ?? null,
    currency: v.currency ?? v.currencyCode ?? 'XAF',
    status: v.status ?? null,
    ref: v.ref ?? v.reference ?? null,
    createdAt: v.createdAt?.toDate?.()?.toISOString?.() ?? v.createdAt ?? null,
  };
}

export const GET = withAdminAuth(async (request: NextRequest) => {
  const kind = request.nextUrl.searchParams.get('kind') ?? 'transfer';
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 500);
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const types = KINDS[kind];
  if (!types) return NextResponse.json({ error: 'UNKNOWN_KIND' }, { status: 400 });
  const snap = await db.collection('transactions').where('type', 'in', types.slice(0, 10)).limit(limit).get()
    .catch(() => null);
  if (!snap) return NextResponse.json({ items: [] });
  return NextResponse.json({ items: snap.docs.map(serialize) });
}, 'transactions');
