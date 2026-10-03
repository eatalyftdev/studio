/**
 * Admin gateway console — last payment attempts with fallback reasons.
 *
 *   GET /api/admin/payments/attempts?limit=100[&provider=notchpay|mesomb]
 *       [&status=failed] — newest first, max 100 rows.
 *
 * Reads Supabase `payment_attempts` (service role). When Supabase is
 * unconfigured (or the migration hasn't been applied yet) returns an empty
 * list with source 'unavailable' instead of failing the console.
 *
 * Auth: `transactions` permission. Rate limited by withAdminAuth.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import type { PaymentAttempt } from '@/lib/payments/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (req: NextRequest) => {
  const params = req.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number(params.get('limit') ?? 100) || 100, 1), 100);
  const provider = params.get('provider');
  const status = params.get('status');

  const { getAdminClient } = await import('@/lib/supabase/admin');
  const sb = getAdminClient();
  if (!sb) return NextResponse.json({ items: [], source: 'unavailable' });

  try {
    let q = sb
      .from('payment_attempts')
      .select(
        'id,internal_reference,provider,provider_reference,provider_transaction_id,status,amount_minor,currency,fees_minor,fallback_from,fallback_reason,created_at'
      )
      .order('created_at', { ascending: false })
      .limit(limit);
    if (provider === 'notchpay' || provider === 'mesomb') q = q.eq('provider', provider);
    if (status) q = q.eq('status', status);
    const { data, error } = await q;
    if (error) return NextResponse.json({ items: [], source: 'unavailable', error: error.message });
    const items: PaymentAttempt[] = (data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.id),
      internalReference: String(r.internal_reference),
      provider: String(r.provider),
      providerReference: (r.provider_reference as string | null) ?? null,
      providerTransactionId: (r.provider_transaction_id as string | null) ?? null,
      status: String(r.status),
      amountMinor: Number(r.amount_minor ?? 0),
      currency: String(r.currency ?? 'XAF'),
      feesMinor: Number(r.fees_minor ?? 0),
      fallbackFrom: (r.fallback_from as string | null) ?? null,
      fallbackReason: (r.fallback_reason as string | null) ?? null,
      createdAt: String(r.created_at),
    }));
    return NextResponse.json({ items, source: 'db' });
  } catch (err) {
    return NextResponse.json({ items: [], source: 'unavailable' });
  }
}, 'transactions');
