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
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';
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

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const profileSnap = await db.collection('kyc_profiles').doc(userId).get();
  if (!profileSnap.exists) return NextResponse.json({ error: 'NO_PROFILE' }, { status: 404 });
  const profile = profileSnap.data() as { status: string; tier: number };

  let tierTarget = 1;
  if (sessionId) {
    const sessionSnap = await db.collection('kyc_sessions').doc(sessionId).get();
    if (!sessionSnap.exists || (sessionSnap.data() as Record<string, unknown>).user_id !== userId) {
      return NextResponse.json({ error: 'SESSION_MISMATCH' }, { status: 400 });
    }
    tierTarget = (sessionSnap.data() as { tier_target: number }).tier_target ?? 1;
  }

  const to = decision === 'APPROVED' ? 'VERIFIED' : 'REJECTED';
  const tier = decision === 'APPROVED' ? Math.max(profile.tier, tierTarget) : profile.tier;
  const now = new Date().toISOString();

  const reviewRef = db.collection('kyc_review_actions').doc();
  await reviewRef.set({
    user_id: userId,
    session_id: sessionId ?? null,
    decision,
    reason,
    actor_id: auth.uid,
    created_at: now,
  });

  const profileUpdate: Record<string, unknown> = {
    status: to,
    tier,
    rejected_reason_code: decision === 'DECLINED' ? 'MANUAL_DECLINE' : null,
    updated_at: now,
  };
  if (decision === 'APPROVED') {
    profileUpdate.verified_at = now;
  } else {
    profileUpdate.verified_at = (profile as unknown as { verified_at: string | null }).verified_at;
  }
  await db.collection('kyc_profiles').doc(userId).update(profileUpdate);
  if (sessionId) {
    await db.collection('kyc_sessions').doc(sessionId).update({ internal_status: to, completed_at: now });
  }
  try {
    await db.collection('profiles').doc(userId).update({ kyc_status: to, kyc_tier: tier });
  } catch {
    // best-effort
  }
  try {
    const legacy = to === 'VERIFIED' ? 'approved' : 'rejected';
    await db.collection('users').doc(userId).set(
      { kycStatus: legacy, kycTier: tier, rejectionReason: decision === 'DECLINED' ? reason : null, kycUpdatedAt: new Date() },
      { merge: true },
    );
    await writeAdminAuditLog({
      actorUid: auth.uid,
      action: 'kyc:review',
      targetType: 'kyc_profile',
      targetId: userId,
      details: { decision, reason },
    });
  } catch {
    // best-effort mirror
  }

  // Notify through the standard hook (FCM; failures never fail the review).
  await emitKycTransition(userId, (profile.status ?? 'NOT_STARTED') as 'NOT_STARTED' | 'PENDING' | 'IN_REVIEW' | 'VERIFIED' | 'REJECTED' | 'EXPIRED', to as 'VERIFIED' | 'REJECTED').catch(() => {});

  return NextResponse.json({ success: true, status: to, tier });
}, 'kyc:review');
