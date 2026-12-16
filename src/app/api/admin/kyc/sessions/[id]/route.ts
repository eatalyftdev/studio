/**
 * GET /api/admin/kyc/sessions/[id] — session detail + timeline (Phase 5).
 *
 * Returns profile, session, current result flags, webhook events for the
 * session, review history, and a provider-console deep link hint. The view
 * itself is audit-logged.
 *
 * Auth: `kyc:view` permission. No document images or PII plaintext ever
 * leave this route (names/DOB stay encrypted).
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(
  async (_request: NextRequest, auth: AuthContext, ctx?: { params: { id: string } }) => {
    const id = ctx?.params.id ?? '';
    if (!id) return NextResponse.json({ error: 'MISSING_ID' }, { status: 400 });

    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

    const sessionSnap = await db.collection('kyc_sessions').doc(id).get();
    if (!sessionSnap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const s = sessionSnap.data() as Record<string, unknown>;
    const uid = s.user_id as string;

    const [profileRes, resultsRes, eventsRes, reviewsRes] = await Promise.all([
      db.collection('kyc_profiles').doc(uid).get(),
      db.collection('kyc_results').where('session_id', '==', id).orderBy('created_at', 'desc').get(),
      db.collection('kyc_webhook_events').where('session_ref', '==', s.provider_session_id as string).orderBy('received_at', 'asc').get(),
      db.collection('kyc_review_actions').where('session_id', '==', id).orderBy('created_at', 'desc').get(),
    ]);

    const timeline: Array<{ at: string | null; kind: string; label: string }> = [
      { at: (s.created_at as string) ?? null, kind: 'session', label: `Session opened (${s.environment})` },
      ...((resultsRes.docs ?? []).map((e) => ({
        at: (e.data().received_at as string) ?? null,
        kind: 'webhook',
        label: `Webhook ${String(e.data().event_id).slice(0, 8)}… ${e.data().signature_valid ? 'verified' : 'REJECTED'}`,
      }))),
      ...((reviewsRes.docs ?? []).map((r) => ({
        at: (r.data().created_at as string) ?? null,
        kind: 'review',
        label: `Manual ${r.data().decision}: ${r.data().reason}`,
      }))),
      ...(s.completed_at ? [{ at: s.completed_at as string, kind: 'session', label: 'Session completed' }] : []),
    ].sort((a, b) => new Date(a.at ?? 0).getTime() - new Date(b.at ?? 0).getTime());

    try {
      await writeAdminAuditLog({
        actorUid: auth.uid,
        action: 'kyc:session:view',
        targetType: 'kyc_session',
        targetId: id,
        details: { user: uid },
      });
    } catch {
      // best-effort
    }

    return NextResponse.json({
      profile: profileRes.exists ? profileRes.data() : null,
      session: s,
      results: resultsRes.docs.map((d) => d.data()),
      webhookEvents: eventsRes.docs.map((d) => d.data()),
      reviews: reviewsRes.docs.map((d) => d.data()),
      timeline,
      // Console lookup: Didit console → Sessions → search by provider_session_id.
      consoleHint: s.provider_session_id as string,
    });
  },
  'kyc:view',
);
