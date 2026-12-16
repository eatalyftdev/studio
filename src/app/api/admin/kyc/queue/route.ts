/**
 * GET /api/admin/kyc/queue — verification queue (Phase 5).
 *
 * Filters: ?status=PENDING|IN_REVIEW|…&tier=0|1|2&country=CM&from=ISO&to=ISO&limit=100
 * Joins each profile with its latest session + current result flags (country,
 * document type, check passes). EVERY read is audit-logged (actor, filters).
 *
 * Auth: `kyc:view` permission. Raw provider statuses included for review
 * context; the app itself never consumes them.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATUSES = ['NOT_STARTED', 'PENDING', 'IN_REVIEW', 'VERIFIED', 'REJECTED', 'EXPIRED'] as const;

async function auditView(actor: string, filters: Record<string, string>, count: number): Promise<void> {
  try {
    await writeAdminAuditLog({
      actorUid: actor,
      action: 'kyc:queue:view',
      targetType: 'kyc_queue',
      details: { ...filters, count },
    });
  } catch {
    // best-effort
  }
}

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const p = request.nextUrl.searchParams;
  const status = (p.get('status') || '').toUpperCase();
  const tier = p.get('tier');
  const country = (p.get('country') || '').toUpperCase();
  const from = p.get('from');
  const to = p.get('to');
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 100), 1), 300);
  if (status && !(STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: 'INVALID_STATUS' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ items: [] });

  let q = db.collection('kyc_profiles').orderBy('updated_at', 'desc').limit(limit * 2);
  if (status) q = q.where('status', '==', status);
  if (tier !== null && tier !== '' && [0, 1, 2].includes(Number(tier))) q = q.where('tier', '==', Number(tier));
  if (from) q = q.where('updated_at', '>=', from);
  if (to) q = q.where('updated_at', '<=', to);
  const snap = await q.get();
  const rows = snap.docs.map((d) => d.data() as Record<string, unknown>);
  const uids = rows.map((r) => r.user_id as string);

  // Latest session per user.
  const sessionByUser = new Map<string, Record<string, unknown>>();
  if (uids.length > 0) {
    const sessionsSnap = await db.collection('kyc_sessions')
      .where('user_id', 'in', uids.slice(0, 30))
      .orderBy('created_at', 'desc')
      .get();
    const seen = new Set<string>();
    for (const s of sessionsSnap.docs) {
      const uid = s.data().user_id as string;
      if (!seen.has(uid)) {
        seen.add(uid);
        sessionByUser.set(uid, s.data() as Record<string, unknown>);
      }
    }
  }

  // Current result flags per user (country filter lives here).
  const resultByUser = new Map<string, Record<string, unknown>>();
  if (uids.length > 0) {
    let rq = db.collection('kyc_results')
      .where('user_id', 'in', uids.slice(0, 30))
      .where('is_current', '==', true);
    if (country) rq = rq.where('issuing_country', '==', country);
    const resultsSnap = await rq.get();
    for (const r of resultsSnap.docs) {
      resultByUser.set(r.data().user_id as string, r.data() as Record<string, unknown>);
    }
  }

  let items = rows.map((r) => ({
    userId: r.user_id,
    status: r.status,
    tier: r.tier,
    attempts: r.attempts,
    verifiedAt: r.verified_at,
    rejectedReasonCode: r.rejected_reason_code,
    updatedAt: r.updated_at,
    session: sessionByUser.get(r.user_id as string) ?? null,
    result: resultByUser.get(r.user_id as string) ?? null,
  }));
  // Country filter narrows to users WITH a matching current result.
  if (country) items = items.filter((i) => i.result !== null);
  items = items.slice(0, limit);

  await auditView(auth.uid, { status, tier: tier ?? '', country, from: from ?? '', to: to ?? '' }, items.length);
  return NextResponse.json({ items });
}, 'kyc:view');
