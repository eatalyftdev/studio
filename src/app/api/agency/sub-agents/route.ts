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
  days: z.coerce.number().int().min(1).max(93).default(30),
});

/**
 * GET /api/agency/sub-agents?agencyId=xxx&days=30
 *
 * Managers see sub-agents inside their OWN agency only (agency scope enforced
 * server-side; agency owner/admin sees everything in the agency). Each row
 * carries trailing sales: tickets sold, gross, boarded, wallet/cash split.
 */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/agency/sub-agents', 60, 60_000);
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
  const { agencyId, days } = parsed.data;

  const scope = await resolveAgencyScope(callerUid);
  if (!canAccessAgency(scope, agencyId)) {
    return NextResponse.json({ success: false, error: 'Forbidden: not authorised for this agency' }, { status: 403 });
  }

  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  try {
    const agentsSnap = await db
      .collection('sub_agents')
      .where('managedAgencyId', '==', agencyId)
      .get();

    const since = new Date();
    since.setDate(since.getDate() - days);

    // One bounded agency query, grouped in memory (avoids per-agent fan-out).
    const salesSnap = await db
      .collection('bus')
      .where('agencyId', '==', agencyId)
      .where('createdAt', '>=', since)
      .limit(5000)
      .get();

    const totals = new Map<string, { tickets: number; gross: number; boarded: number; wallet: number; cash: number }>();
    salesSnap.forEach((doc) => {
      const t = normalizeTicket(doc.data() as Record<string, unknown>);
      if (t.cancelled || !t.paid || !t.sellerId) return;
      let row = totals.get(t.sellerId);
      if (!row) {
        row = { tickets: 0, gross: 0, boarded: 0, wallet: 0, cash: 0 };
        totals.set(t.sellerId, row);
      }
      row.tickets += 1;
      row.gross += t.amountMinor;
      if (t.boarded) row.boarded += 1;
      if (t.channel === 'wallet') row.wallet += t.amountMinor;
      else if (t.channel === 'cash') row.cash += t.amountMinor;
    });

    const agents = agentsSnap.docs.map((d) => {
      const a = d.data() as Record<string, unknown>;
      const sales = totals.get(d.id) ?? { tickets: 0, gross: 0, boarded: 0, wallet: 0, cash: 0 };
      return {
        uid: d.id,
        name: a.name ?? '',
        email: a.email ?? '',
        phoneNumber: a.phoneNumber ?? '',
        stationName: a.stationName ?? '',
        active: (a.active ?? a.isActive ?? true) as boolean,
        sales,
      };
    });

    logger.info('sub-agents: list', { userId: callerUid, extra: { agencyId, count: agents.length } });
    return NextResponse.json({ success: true, agencyId, days, agents });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    logger.error('sub-agents: list failed', { extra: { err: message, agencyId } });
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
