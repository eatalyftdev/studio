/**
 * GET /api/admin/fintech/wallets?search=&limit=100 — per-currency balances
 * explorer from the Supabase `wallet_balances` mirror (Phase 3).
 * Auth: `transactions` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest) => {
  const search = request.nextUrl.searchParams.get('search')?.trim() ?? '';
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 300);
  try {
    let query = supabaseAdmin
      .from('wallet_balances')
      .select('wallet_ref, user_id, currency_code, balance_minor, total_credited_minor, total_debited_minor, is_frozen, updated_at')
      .order('updated_at', { ascending: false })
      .limit(limit);
    if (search) query = query.ilike('user_id', `%${search}%`);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return NextResponse.json({ items: data ?? [] });
  } catch (err) {
    return NextResponse.json({ items: [], warning: (err as Error)?.message ?? 'unavailable' });
  }
}, 'transactions');
