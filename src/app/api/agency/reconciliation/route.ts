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
import { normalizeTicket, reconciliationFlag } from '@/lib/bus/tickets';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const QuerySchema = z.object({
  agencyId: z.string().trim().min(1).max(128),
  /** Day to reconcile (defaults to today, agency timezone assumed WAT). */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

/**
 * GET /api/agency/reconciliation?agencyId=xxx&date=YYYY-MM-DD
 *
 * Sub-agent daily sales vs station verification: per seller, paid tickets
 * sold, gross, wallet/cash split, boarded count, and a mismatch flag
 * (unboarded tickets). Mismatches are returned as `alerts` for the manager
 * reconciliation view (panel popup). Scoped to the caller's agency.
 */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/agency/reconciliation', 60, 60_000);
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
  const { agencyId } = parsed.data;
  const day = parsed.data.date ?? new Date().toISOString().slice(0, 10);
  const start = new Date(`${day}T00:00:00`);
  const end = new Date(`${day}T00:00:00`);
  end.setDate(end.getDate() + 1);

  const scope = await resolveAgencyScope(callerUid);
  if (!canAccessAgency(scope, agencyId)) {
    return NextResponse.json({ success: false, error: 'Forbidden: not authorised for this agency' }, { status: 403 });
  }

  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  try {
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

    const rows = new Map<string, { tickets: number; gross: number; wallet: number; cash: number; boarded: number }>();
    salesSnap.forEach((doc) => {
      const t = normalizeTicket(doc.data() as Record<string, unknown>);
      if (t.cancelled || !t.sellerId) return;
      let row = rows.get(t.sellerId);
      if (!row) {
        row = { tickets: 0, gross: 0, wallet: 0, cash: 0, boarded: 0 };
        rows.set(t.sellerId, row);
      }
      if (!t.paid) return;
      row.tickets += 1;
      row.gross += t.amountMinor;
      if (t.channel === 'wallet') row.wallet += t.amountMinor;
      else if (t.channel === 'cash') row.cash += t.amountMinor;
      if (t.boarded) row.boarded += 1;
    });

    const sellers = Array.from(rows.entries()).map(([sellerId, r]) => ({
      sellerId,
      sellerName: names.get(sellerId) || null,
      ...r,
      flag: reconciliationFlag({
        ticketsSold: r.tickets,
        ticketsBoarded: r.boarded,
        grossSalesMinor: r.gross,
      }),
    }));
    const alerts = sellers.filter((s) => s.flag !== 'ok');

    logger.info('reconciliation: computed', {
      userId: callerUid,
      extra: { agencyId, day, sellers: sellers.length, alerts: alerts.length },
    });
    return NextResponse.json({ success: true, agencyId, day, sellers, alerts });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    logger.error('reconciliation: failed', { extra: { err: message, agencyId } });
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
