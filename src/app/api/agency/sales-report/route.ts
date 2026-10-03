export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { resolveAgencyScope, canAccessAgency } from '@/lib/bus/agency-scope';
import { normalizeTicket } from '@/lib/bus/tickets';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const QuerySchema = z.object({
  agencyId: z.string().trim().min(1).max(128),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  format: z.enum(['json', 'csv']).default('json'),
}).refine((v) => v.from <= v.to, { message: 'from must be on or before to.' })
  .refine((v) => {
    const days = (new Date(v.to).getTime() - new Date(v.from).getTime()) / 86_400_000;
    return days <= 93;
  }, { message: 'Range too wide (max 93 days).' });

function toCsv(rows: Array<Record<string, string | number>>): string {
  const header = ['day', 'seller_id', 'seller_name', 'tickets', 'gross_xaf', 'wallet_xaf', 'cash_xaf', 'boarded'];
  const esc = (v: string | number): string => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header.join(','), ...rows.map((r) => header.map((h) => esc(r[h] ?? '')).join(','))].join('\n');
}

/**
 * GET /api/agency/sales-report?agencyId=xxx&from=YYYY-MM-DD&to=YYYY-MM-DD&format=json|csv
 *
 * Sales report with export: per-day per-seller paid ticket totals, wallet vs
 * cash split, boarded count. format=csv downloads a spreadsheet-ready file.
 * Scoped to the caller's agency. Max 93-day window, 5000 tickets scanned.
 */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/agency/sales-report', 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const callerUid = tokenResult.decoded.uid;

  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = QuerySchema.safeParse(params);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid query' },
      { status: 400 }
    );
  }
  const { agencyId, from, to, format } = parsed.data;

  const scope = await resolveAgencyScope(callerUid);
  if (!canAccessAgency(scope, agencyId)) {
    return NextResponse.json({ success: false, error: 'Forbidden: not authorised for this agency' }, { status: 403 });
  }

  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  try {
    const start = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T00:00:00`);
    end.setDate(end.getDate() + 1);

    const [salesSnap, agentsSnap] = await Promise.all([
      db.collection('bus')
        .where('agencyId', '==', agencyId)
        .where('createdAt', '>=', start)
        .where('createdAt', '<', end)
        .limit(5000)
        .get(),
      db.collection('sub_agents').where('managedAgencyId', '==', agencyId).get(),
    ]);

    const names = new Map<string, string>();
    agentsSnap.forEach((d) => {
      names.set(d.id, String((d.data() as Record<string, unknown>).name || d.id));
    });

    const grid = new Map<string, { tickets: number; gross: number; wallet: number; cash: number; boarded: number }>();
    salesSnap.forEach((doc) => {
      const raw = doc.data() as Record<string, unknown>;
      const t = normalizeTicket(raw);
      if (t.cancelled || !t.paid || !t.sellerId) return;
      const created = raw.createdAt as { toDate?: () => Date } | undefined;
      const day = created?.toDate?.().toISOString().slice(0, 10) ?? from;
      const key = `${day}|${t.sellerId}`;
      let row = grid.get(key);
      if (!row) {
        row = { tickets: 0, gross: 0, wallet: 0, cash: 0, boarded: 0 };
        grid.set(key, row);
      }
      row.tickets += 1;
      row.gross += t.amountMinor;
      if (t.channel === 'wallet') row.wallet += t.amountMinor;
      else if (t.channel === 'cash') row.cash += t.amountMinor;
      if (t.boarded) row.boarded += 1;
    });

    const rows = Array.from(grid.entries())
      .map(([key, v]) => {
        const [day, sellerId] = key.split('|');
        return {
          day,
          seller_id: sellerId,
          seller_name: names.get(sellerId) || '',
          tickets: v.tickets,
          gross_xaf: v.gross,
          wallet_xaf: v.wallet,
          cash_xaf: v.cash,
          boarded: v.boarded,
        };
      })
      .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.seller_id.localeCompare(b.seller_id)));

    const totals = rows.reduce(
      (acc, r) => ({
        tickets: acc.tickets + r.tickets,
        gross: acc.gross + r.gross_xaf,
        wallet: acc.wallet + r.wallet_xaf,
        cash: acc.cash + r.cash_xaf,
        boarded: acc.boarded + r.boarded,
      }),
      { tickets: 0, gross: 0, wallet: 0, cash: 0, boarded: 0 }
    );

    logger.info('sales-report: computed', { userId: callerUid, extra: { agencyId, from, to, rows: rows.length } });

    if (format === 'csv') {
      return new NextResponse(toCsv(rows), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="sales-${agencyId}-${from}-${to}.csv"`,
        },
      });
    }
    return NextResponse.json({ success: true, agencyId, from, to, rows, totals });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    logger.error('sales-report: failed', { extra: { err: message, agencyId } });
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
