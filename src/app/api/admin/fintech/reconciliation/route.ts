/**
 * GET /api/admin/fintech/reconciliation?days=7 — bounded totals (Phase 3).
 *
 * Scans ≤1000 recent `transactions` docs and groups count + amount by
 * type:status. `truncated: true` means the window exceeds the scan budget —
 * narrow `days` for exact figures. Auth: `transactions` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest) => {
  const days = Math.min(Math.max(Number(request.nextUrl.searchParams.get('days') ?? 7), 1), 90);
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const since = new Date(Date.now() - days * 86_400_000);
  const snap = await db.collection('transactions').where('createdAt', '>=', since).limit(1000).get()
    .catch(() => null);
  const totals = new Map<string, { count: number; amount: number }>();
  let scanned = 0;
  if (snap) {
    for (const d of snap.docs) {
      scanned++;
      const v = d.data();
      const key = `${v.type ?? 'unknown'}:${v.status ?? 'unknown'}`;
      const cur = totals.get(key) ?? { count: 0, amount: 0 };
      cur.count++;
      cur.amount += Number(v.amount ?? v.amountMinor ?? 0);
      totals.set(key, cur);
    }
  }
  return NextResponse.json({
    since: since.toISOString(),
    scanned,
    truncated: scanned >= 1000,
    groups: [...totals.entries()].map(([key, t]) => ({ key, ...t })),
  });
}, 'transactions');
