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
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(
  async (_request: NextRequest, auth: AuthContext, ctx?: { params: { id: string } }) => {
    const id = ctx?.params.id ?? '';
    if (!id) return NextResponse.json({ error: 'MISSING_ID' }, { status: 400 });

    const { data: session, error } = await supabaseAdmin.from('kyc_sessions').select('*').eq('id', id).maybeSingle();
    if (error || !session) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const s = session as Record<string, unknown>;
    const uid = s.user_id as string;

    const [profileRes, resultsRes, eventsRes, reviewsRes] = await Promise.all([
      supabaseAdmin.from('kyc_profiles').select('*').eq('user_id', uid).maybeSingle(),
      supabaseAdmin.from('kyc_results').select('document_type, issuing_country, liveness_pass, face_match_pass, ip_check_pass, aml_pass, address_pass, is_current, retained_until, created_at').eq('session_id', id).order('created_at', { ascending: false }),
      supabaseAdmin.from('kyc_webhook_events').select('event_id, signature_valid, processed_at, received_at').eq('session_ref', s.provider_session_id).order('received_at', { ascending: true }),
      supabaseAdmin.from('kyc_review_actions').select('decision, reason, actor_id, created_at').eq('session_id', id).order('created_at', { ascending: false }),
    ]);

    const timeline: Array<{ at: string | null; kind: string; label: string }> = [
      { at: (s.created_at as string) ?? null, kind: 'session', label: `Session opened (${s.environment})` },
      ...(((eventsRes.data ?? []) as Array<Record<string, unknown>>).map((e) => ({
        at: (e.received_at as string) ?? null,
        kind: 'webhook',
        label: `Webhook ${String(e.event_id).slice(0, 8)}… ${e.signature_valid ? 'verified' : 'REJECTED'}`,
      }))),
      ...(((reviewsRes.data ?? []) as Array<Record<string, unknown>>).map((r) => ({
        at: (r.created_at as string) ?? null,
        kind: 'review',
        label: `Manual ${r.decision}: ${r.reason}`,
      }))),
      ...(s.completed_at ? [{ at: s.completed_at as string, kind: 'session', label: 'Session completed' }] : []),
    ].sort((a, b) => new Date(a.at ?? 0).getTime() - new Date(b.at ?? 0).getTime());

    try {
      const db = getAdminFirestore();
      if (db) {
        await db.collection('audit_logs').add({
          action: 'kyc:session:view',
          actor_id: auth.uid,
          target_id: id,
          target_type: 'kyc_session',
          details: { user: uid },
          created_at: new Date(),
        });
      }
    } catch {
      // best-effort
    }

    return NextResponse.json({
      profile: profileRes.data ?? null,
      session: s,
      results: resultsRes.data ?? [],
      webhookEvents: eventsRes.data ?? [],
      reviews: reviewsRes.data ?? [],
      timeline,
      // Console lookup: Didit console → Sessions → search by provider_session_id.
      consoleHint: s.provider_session_id as string,
    });
  },
  'kyc:view',
);
