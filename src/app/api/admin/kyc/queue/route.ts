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
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATUSES = ['NOT_STARTED', 'PENDING', 'IN_REVIEW', 'VERIFIED', 'REJECTED', 'EXPIRED'] as const;

async function auditView(actor: string, filters: Record<string, string>, count: number): Promise<void> {
  try {
    const db = getAdminFirestore();
    if (!db) return;
    await db.collection('audit_logs').add({
      action: 'kyc:queue:view',
      actor_id: actor,
      target_id: null,
      target_type: 'kyc_queue',
      details: { ...filters, count },
      created_at: new Date(),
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

  let query = supabaseAdmin.from('kyc_profiles').select('*').order('updated_at', { ascending: false }).limit(limit * 2);
  if (status) query = query.eq('status', status);
  if (tier !== null && tier !== '' && [0, 1, 2].includes(Number(tier))) query = query.eq('tier', Number(tier));
  if (from) query = query.gte('updated_at', from);
  if (to) query = query.lte('updated_at', to);
  const { data: profiles, error } = await query;
  if (error) return NextResponse.json({ error: 'QUEUE_FAILED', message: error.message }, { status: 500 });

  const rows = (profiles ?? []) as Array<Record<string, unknown>>;
  const uids = rows.map((r) => r.user_id as string);

  // Latest session per user.
  const sessionByUser = new Map<string, Record<string, unknown>>();
  if (uids.length > 0) {
    const { data: sessions } = await supabaseAdmin
      .from('kyc_sessions')
      .select('id, user_id, provider_session_id, workflow_id, environment, provider_status, internal_status, tier_target, created_at, completed_at')
      .in('user_id', uids)
      .order('created_at', { ascending: false });
    for (const s of ((sessions ?? []) as Array<Record<string, unknown>>)) {
      if (!sessionByUser.has(s.user_id as string)) sessionByUser.set(s.user_id as string, s);
    }
  }

  // Current result flags per user (country filter lives here).
  const resultByUser = new Map<string, Record<string, unknown>>();
  if (uids.length > 0) {
    let rq = supabaseAdmin
      .from('kyc_results')
      .select('user_id, document_type, issuing_country, liveness_pass, face_match_pass, ip_check_pass, aml_pass, address_pass, created_at')
      .in('user_id', uids)
      .eq('is_current', true);
    if (country) rq = rq.eq('issuing_country', country);
    const { data: results } = await rq;
    for (const r of ((results ?? []) as Array<Record<string, unknown>>)) resultByUser.set(r.user_id as string, r);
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
