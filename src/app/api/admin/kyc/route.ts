/**
 * GET|POST /api/admin/kyc — Didit KYC sessions admin.
 *
 * GET  — list sessions joined with users/{uid} profile (Firestore).
 *        Filters: ?status=PENDING|IN_REVIEW|VERIFIED|REJECTED|EXPIRED&userId=&limit=100
 * POST — approve/reject a session. Updates kyc_sessions (Supabase) +
 *        users/{uid} (Firestore) + admin_audit_log.
 *
 * Auth: `kyc:review` for POST; `kyc:view` for GET.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';
import { emitKycTransition } from '@/lib/kyc/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SESSION_STATUSES = ['NOT_STARTED', 'PENDING', 'IN_REVIEW', 'VERIFIED', 'REJECTED', 'EXPIRED'] as const;

const ReviewBody = z.object({
  sessionId: z.string().uuid(),
  decision: z.enum(['APPROVED', 'REJECTED']),
  reason: z.string().trim().min(5).max(500),
});

async function audit(actor: string, action: string, targetId: string, details: Record<string, unknown>): Promise<void> {
  try {
    await writeAdminAuditLog({
      actorUid: actor,
      action,
      targetType: 'kyc_session',
      targetId,
      details,
    });
  } catch {
    // best-effort
  }
}

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const p = request.nextUrl.searchParams;
  const status = (p.get('status') || '').toUpperCase();
  const userId = p.get('userId') || '';
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 100), 1), 300);
  if (status && !(SESSION_STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: 'INVALID_STATUS' }, { status: 400 });
  }

  let query = supabaseAdmin
    .from('kyc_sessions')
    .select('id, user_id, provider_session_id, workflow_id, environment, provider_status, internal_status, tier_target, created_at, completed_at')
    .order('created_at', { ascending: false })
    .limit(limit * 2);
  if (status) query = query.eq('internal_status', status);
  if (userId) query = query.eq('user_id', userId);
  const { data: sessions, error } = await query;
  if (error) return NextResponse.json({ error: 'QUEUE_FAILED', message: error.message }, { status: 500 });

  const rows = (sessions ?? []) as Array<Record<string, unknown>>;
  const uids = [...new Set(rows.map((r) => r.user_id as string).filter((v): v is string => !!v))];

  // Join with Firestore users/{uid} for display fields.
  const userById = new Map<string, Record<string, unknown>>();
  const db = getAdminFirestore();
  if (db && uids.length > 0) {
    await Promise.all(uids.map(async (uid) => {
      try {
        const snap = await db.collection('users').doc(uid).get();
        if (snap.exists) userById.set(uid, snap.data() as Record<string, unknown>);
      } catch { /* best-effort per-user */ }
    }));
  }

  const items = rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    providerSessionId: r.provider_session_id,
    workflowId: r.workflow_id,
    environment: r.environment,
    providerStatus: r.provider_status,
    internalStatus: r.internal_status,
    tierTarget: r.tier_target,
    createdAt: r.created_at,
    completedAt: r.completed_at,
    user: userById.get(r.user_id as string) ?? null,
  }));

  await audit(auth.uid, 'kyc:sessions:view', 'all', { status, userId, count: items.length });
  return NextResponse.json({ items });
}, 'kyc:view');

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = ReviewBody.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected { sessionId, decision: APPROVED|REJECTED, reason (min 5 chars) }.' }, { status: 400 });
  }
  const { sessionId, decision, reason } = parsed.data;

  const { data: session } = await supabaseAdmin.from('kyc_sessions').select('id, user_id, internal_status, tier_target').eq('id', sessionId).maybeSingle();
  if (!session) return NextResponse.json({ error: 'NO_SESSION' }, { status: 404 });
  const s = session as { user_id: string; internal_status: string; tier_target: number };

  const to = decision === 'APPROVED' ? 'VERIFIED' : 'REJECTED';
  const now = new Date().toISOString();

  const { error: updErr } = await supabaseAdmin.from('kyc_sessions').update({
    internal_status: to,
    completed_at: now,
  }).eq('id', sessionId);
  if (updErr) return NextResponse.json({ error: 'UPDATE_FAILED', message: updErr.message }, { status: 500 });

  // Mirror to Firestore users/{uid}.
  try {
    const db = getAdminFirestore();
    if (db) {
      const legacy = to === 'VERIFIED' ? 'approved' : 'rejected';
      await db.collection('users').doc(s.user_id).set({
        kycStatus: legacy,
        kycTier: decision === 'APPROVED' ? Math.max(1, s.tier_target ?? 1) : null,
        rejectionReason: decision === 'REJECTED' ? reason : null,
        kycUpdatedAt: new Date(),
      }, { merge: true });
    }
  } catch {
    // best-effort mirror
  }

  // Notify via standard hook.
  try {
    await emitKycTransition(s.user_id, (s.internal_status as any), to as any).catch(() => {});
  } catch {}

  await audit(auth.uid, `kyc:session:${decision.toLowerCase()}`, sessionId, { userId: s.user_id, decision, reason });

  return NextResponse.json({ success: true, status: to, sessionId });
}, 'kyc:review');
