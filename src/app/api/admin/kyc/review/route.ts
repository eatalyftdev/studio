/**
 * POST /api/admin/kyc/review — manual approve/decline (Phase 5).
 *
 * Body: { userId, sessionId?, decision: 'APPROVED'|'DECLINED', reason (required) }.
 * Writes kyc_review_actions + transitions profile/session + mirrors
 * (Supabase profiles + Firestore users doc) + audit_logs + notifies via the
 * service hook. APPROVED grants max(current tier, session tier_target).
 *
 * Auth: `kyc:review` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { emitKycTransition } from '@/lib/kyc/service';
import '@/lib/kyc/notify';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  userId: z.string().min(1).max(128),
  sessionId: z.string().uuid().optional(),
  decision: z.enum(['APPROVED', 'DECLINED']),
  reason: z.string().trim().min(5).max(500),
});

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected { userId, sessionId?, decision, reason (min 5 chars) }.' }, { status: 400 });
  }
  const { userId, sessionId, decision, reason } = parsed.data;

  const { data: profile } = await supabaseAdmin.from('kyc_profiles').select('*').eq('user_id', userId).maybeSingle();
  if (!profile) return NextResponse.json({ error: 'NO_PROFILE' }, { status: 404 });
  const p = profile as { status: string; tier: number };

  let tierTarget = 1;
  if (sessionId) {
    const { data: session } = await supabaseAdmin.from('kyc_sessions').select('tier_target, user_id').eq('id', sessionId).maybeSingle();
    if (!session || (session as { user_id: string }).user_id !== userId) {
      return NextResponse.json({ error: 'SESSION_MISMATCH' }, { status: 400 });
    }
    tierTarget = (session as { tier_target: number }).tier_target ?? 1;
  }

  const to = decision === 'APPROVED' ? 'VERIFIED' : 'REJECTED';
  const tier = decision === 'APPROVED' ? Math.max(p.tier, tierTarget) : p.tier;
  const now = new Date().toISOString();

  const { error: reviewErr } = await supabaseAdmin.from('kyc_review_actions').insert({
    user_id: userId,
    session_id: sessionId ?? null,
    decision,
    reason,
    actor_id: auth.uid,
  });
  if (reviewErr) return NextResponse.json({ error: 'REVIEW_FAILED', message: reviewErr.message }, { status: 500 });

  await supabaseAdmin.from('kyc_profiles').update({
    status: to,
    tier,
    verified_at: decision === 'APPROVED' ? now : (profile as { verified_at: string | null }).verified_at,
    rejected_reason_code: decision === 'DECLINED' ? 'MANUAL_DECLINE' : null,
    updated_at: now,
  }).eq('user_id', userId);
  if (sessionId) {
    await supabaseAdmin.from('kyc_sessions').update({ internal_status: to, completed_at: now }).eq('id', sessionId);
  }
  try {
    await supabaseAdmin.from('profiles').update({ kyc_status: to, kyc_tier: tier }).eq('firebase_uid', userId);
  } catch {
    // best-effort
  }
  try {
    const db = getAdminFirestore();
    if (db) {
      const legacy = to === 'VERIFIED' ? 'approved' : 'rejected';
      await db.collection('users').doc(userId).set(
        { kycStatus: legacy, kycTier: tier, rejectionReason: decision === 'DECLINED' ? reason : null, kycUpdatedAt: new Date() },
        { merge: true },
      );
      await db.collection('audit_logs').add({
        action: 'kyc:review',
        actor_id: auth.uid,
        target_id: userId,
        target_type: 'kyc_profile',
        details: { decision, reason },
        created_at: new Date(),
      });
    }
  } catch {
    // best-effort mirror
  }

  // Notify through the standard hook (FCM; failures never fail the review).
  await emitKycTransition(userId, (p.status ?? 'NOT_STARTED') as 'NOT_STARTED' | 'PENDING' | 'IN_REVIEW' | 'VERIFIED' | 'REJECTED' | 'EXPIRED', to as 'VERIFIED' | 'REJECTED').catch(() => {});

  return NextResponse.json({ success: true, status: to, tier });
}, 'kyc:review');
