/**
 * GET /api/admin/boxo/reconciliation?month=YYYY-MM
 *
 * Monthly Boxo settlement reconciliation (admin-only): paid orders grouped by
 * app/category with wholesale, markup, platform-fee and customer-total sums
 * in integer minor units (100 minor = 1 XAF). Defaults to the current month.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { dbQuery } from '@/lib/db/mysql';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ReconciliationRow {
  app_id: string;
  category: string;
  orders: number | string;
  wholesale_minor: number | string | null;
  markup_minor: number | string | null;
  customer_total_minor: number | string | null;
  platform_fee_minor: number | string | null;
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if ('error' in auth) return auth.error;

  const monthParam = request.nextUrl.searchParams.get('month');
  const now = new Date();
  const month = monthParam ?? `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  if (!MONTH_RE.test(month)) {
    return NextResponse.json(
      { success: false, error: 'INVALID_MONTH', message: 'month must be YYYY-MM.' },
      { status: 400 },
    );
  }

  const [year, mon] = month.split('-').map(Number);
  const start = new Date(Date.UTC(year, mon - 1, 1));
  const end = new Date(Date.UTC(year, mon, 1));

  try {
    const rows = await dbQuery<ReconciliationRow[]>(
      `SELECT p.app_id AS app_id,
              i.kind AS category,
              COUNT(*) AS orders,
              COALESCE(SUM(p.boxo_wholesale_amount_minor), 0) AS wholesale_minor,
              COALESCE(SUM(i.markup_amount_minor), 0) AS markup_minor,
              COALESCE(SUM(i.customer_total_amount_minor), 0) AS customer_total_minor,
              COALESCE(SUM(CAST(JSON_UNQUOTE(JSON_EXTRACT(p.pricing_snapshot, '$.platformFeeAmount')) AS UNSIGNED) * 100), 0) AS platform_fee_minor
         FROM boxo_order_payments p
         JOIN boxo_order_intents i ON i.id = p.intent_id
        WHERE p.status = 'paid' AND p.created_at >= ? AND p.created_at < ?
        GROUP BY p.app_id, i.kind
        ORDER BY p.app_id, i.kind`,
      [start, end],
    );

    const toNum = (v: number | string | null | undefined) => {
      const n = Number(v ?? 0);
      return Number.isFinite(n) ? n : 0;
    };

    const items = rows.map((r) => ({
      appId: r.app_id,
      category: r.category,
      orders: toNum(r.orders),
      wholesaleMinor: toNum(r.wholesale_minor),
      markupMinor: toNum(r.markup_minor),
      customerTotalMinor: toNum(r.customer_total_minor),
      platformFeeMinor: toNum(r.platform_fee_minor),
    }));

    const totals = items.reduce(
      (acc, r) => ({
        orders: acc.orders + r.orders,
        wholesaleMinor: acc.wholesaleMinor + r.wholesaleMinor,
        markupMinor: acc.markupMinor + r.markupMinor,
        customerTotalMinor: acc.customerTotalMinor + r.customerTotalMinor,
        platformFeeMinor: acc.platformFeeMinor + r.platformFeeMinor,
      }),
      { orders: 0, wholesaleMinor: 0, markupMinor: 0, customerTotalMinor: 0, platformFeeMinor: 0 },
    );

    return NextResponse.json(
      { success: true, month, rows: items, totals },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: 'RECONCILIATION_FAILED',
        message: err instanceof Error ? err.message : 'Could not build reconciliation.',
      },
      { status: 500 },
    );
  }
}
