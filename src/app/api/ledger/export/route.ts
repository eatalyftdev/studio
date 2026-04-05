import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';


/**
 * @fileOverview EataLyft Horizon — Ledger Export API
 * Server-side route that aggregates ALL financial data across every collection
 * and returns a downloadable CSV or JSON payload filtered by date, role, service.
 *
 * GET /api/ledger/export?format=csv&startDate=...&endDate=...&serviceType=...&role=...
 */

const SERVICE_COLLECTIONS: Record<string, string> = {
  ride:      'rides',
  food:      'food_orders',
  parcel:    'parcels',
  bus:       'bus',
  handyman:  'handyman_jobs',
  nanny:     'nanny_jobs',
  hotel:     'hotel_bookings',
  wallet:    'transactions',
};

function safeTimestamp(val: any): Date {
  if (!val) return new Date();
  if (typeof val.toDate === 'function') return val.toDate();
  if (val._seconds) return new Date(val._seconds * 1000);
  return new Date(val);
}

function toCsv(rows: any[]): string {
  if (!rows.length) return '';
  const fields = Object.keys(rows[0]);
  const escape = (v: any) => {
    const s = v == null ? '' : String(v);
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = fields.join(',');
  const body = rows.map(row => fields.map(f => escape(row[f])).join(',')).join('\n');
  return `${header}\n${body}`;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const format    = searchParams.get('format') || 'csv';
    const startDate = searchParams.get('startDate');
    const endDate   = searchParams.get('endDate');
    const serviceFilter = searchParams.get('serviceType') || 'all';
    const limit     = Math.min(parseInt(searchParams.get('limit') || '2000'), 5000);
    const monthly   = searchParams.get('monthly'); // e.g. "2025-03"

    const db = getDb();
    if (!db) return NextResponse.json({ error: 'DB unavailable' }, { status: 503 });

    // Build date window
    let start: Date | null = null;
    let end:   Date | null = null;

    if (monthly) {
      const [yr, mo] = monthly.split('-').map(Number);
      start = new Date(yr, mo - 1, 1, 0, 0, 0);
      end   = new Date(yr, mo, 0, 23, 59, 59);
    } else {
      if (startDate) start = new Date(startDate);
      if (endDate)   end   = new Date(endDate);
    }

    const rows: any[] = [];

    // 1. Global transactions collection (wallet top-ups, payouts, credits)
    {
      let q = db.collection('transactions').orderBy('transactionDate', 'desc').limit(limit);
      if (start) q = q.where('transactionDate', '>=', start) as any;
      if (end)   q = q.where('transactionDate', '<=', end)   as any;
      const snap = await q.get();
      snap.forEach(d => {
        const data = d.data();
        const date = safeTimestamp(data.transactionDate);
        rows.push({
          Reference:   d.id,
          Date:        date.toISOString(),
          Type:        data.type || 'transaction',
          Service:     data.serviceType || 'wallet',
          Status:      data.status || 'pending',
          Amount:      data.amount || 0,
          Fee:         data.fee || 0,
          Total:       data.totalAmount || data.amount || 0,
          UserId:      data.userId || '',
          Method:      data.method || '',
          Details:     data.details || data.description || '',
          Currency:    'XAF',
        });
      });
    }

    // 2. Payout requests
    {
      let q = db.collection('payout_requests').orderBy('requestedAt', 'desc').limit(500);
      if (start) q = q.where('requestedAt', '>=', start) as any;
      if (end)   q = q.where('requestedAt', '<=', end)   as any;
      const snap = await q.get();
      snap.forEach(d => {
        const data = d.data();
        const date = safeTimestamp(data.requestedAt);
        rows.push({
          Reference:   `PAY-${d.id}`,
          Date:        date.toISOString(),
          Type:        'payout',
          Service:     'payout',
          Status:      data.status || 'pending',
          Amount:      data.amount || 0,
          Fee:         data.fee || 0,
          Total:       data.netAmount || data.amount || 0,
          UserId:      data.userId || '',
          Method:      data.method || '',
          Details:     data.methodDetails || '',
          Currency:    'XAF',
        });
      });
    }

    // 3. Service-specific collections for GMV
    const collectionsToExport = serviceFilter === 'all'
      ? Object.values(SERVICE_COLLECTIONS).filter(c => c !== 'transactions')
      : [SERVICE_COLLECTIONS[serviceFilter]].filter(Boolean);

    for (const col of collectionsToExport) {
      const dateField = col === 'food_orders' ? 'orderDate'
        : col === 'handyman_jobs' || col === 'nanny_jobs' ? 'scheduledAt'
        : 'createdAt';

      try {
        let q = db.collection(col).orderBy(dateField, 'desc').limit(500);
        if (start) q = q.where(dateField, '>=', start) as any;
        if (end)   q = q.where(dateField, '<=', end)   as any;
        const snap = await q.get();
        snap.forEach(d => {
          const data = d.data();
          const date = safeTimestamp(data[dateField]);
          const service = col.replace('_', ' ').replace('_', ' ');
          const amount = data.fare || data.totalAmount || data.price || data.estimatedCost || data.totalCost || 0;
          const fee = Math.round(amount * 0.15); // 15% platform commission
          rows.push({
            Reference:   d.id,
            Date:        date.toISOString(),
            Type:        'service',
            Service:     service,
            Status:      data.status || 'pending',
            Amount:      amount,
            Fee:         fee,
            Total:       amount,
            UserId:      data.userId || data.customerId || '',
            Method:      data.paymentMethod || 'cash',
            Details:     data.pickupAddress || data.address || data.from || data.category || '',
            Currency:    'XAF',
          });
        });
      } catch {
        // Collection may not exist yet
      }
    }

    // Sort all rows by date desc
    rows.sort((a, b) => new Date(b.Date).getTime() - new Date(a.Date).getTime());

    // Build summary
    const summary = {
      totalRows:    rows.length,
      totalGMV:     rows.reduce((s, r) => s + Number(r.Amount), 0),
      totalFees:    rows.reduce((s, r) => s + Number(r.Fee), 0),
      startDate:    start?.toISOString() ?? null,
      endDate:      end?.toISOString() ?? null,
      generatedAt:  new Date().toISOString(),
      byService: rows.reduce((acc: Record<string, number>, r) => {
        acc[r.Service] = (acc[r.Service] || 0) + Number(r.Amount);
        return acc;
      }, {}),
    };

    if (format === 'json') {
      return NextResponse.json({ summary, rows });
    }

    // CSV
    const csv = toCsv(rows);
    const filename = monthly
      ? `eatalyft_ledger_${monthly}.csv`
      : `eatalyft_ledger_${new Date().toISOString().slice(0, 10)}.csv`;

    return new NextResponse(csv, {
      headers: {
        'Content-Type':        'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'X-Total-Rows':        String(rows.length),
        'X-Total-GMV':         String(summary.totalGMV),
        'X-Total-Fees':        String(summary.totalFees),
      },
    });
  } catch (err: any) {
    console.error('[Ledger Export]', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
