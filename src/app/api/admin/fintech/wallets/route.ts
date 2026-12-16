/**
 * GET /api/admin/fintech/wallets?search=&limit=100 — per-currency balances
 * explorer from Firestore `wallets` collection.
 * Auth: `transactions` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest) => {
  const search = request.nextUrl.searchParams.get('search')?.trim() ?? '';
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 300);
  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ items: [], warning: 'DB_OFFLINE' });
    let query: any = db.collection('wallets').orderBy('updatedAt', 'desc').limit(limit);
    if (search) {
      query = query.where('userId', '>=', search).where('userId', '<=', search + '\uffff');
    }
    const snap = await query.get().catch(() => null);
    const items = (snap?.docs.map(d => {
      const v = d.data();
      return {
        wallet_ref: v.walletRef ?? v.wallet_ref ?? d.id,
        user_id: v.userId ?? v.user_id ?? d.id,
        currency_code: v.currencyCode ?? v.currency_code ?? 'XAF',
        balance_minor: Number(v.balanceMinor ?? v.balance_minor ?? 0),
        total_credited_minor: Number(v.totalCreditedMinor ?? v.total_credited_minor ?? 0),
        total_debited_minor: Number(v.totalDebitedMinor ?? v.total_debited_minor ?? 0),
        is_frozen: Boolean(v.isFrozen ?? v.is_frozen ?? false),
        updated_at: v.updatedAt?.toDate?.()?.toISOString?.() ?? v.updatedAt ?? null,
      };
    })) ?? [];
    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json({ items: [], warning: (err as Error)?.message ?? 'unavailable' });
  }
}, 'transactions');
