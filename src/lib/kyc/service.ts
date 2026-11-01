/**
 * EataLyft KYC — Orchestration service (Phase 2, server-only).
 *
 * Owns profiles, sessions, status transitions, webhook application and the
 * encrypted results store. Firestore is NOT the KYC store — Supabase is
 * (service role). Notifications go through a pluggable notifier (default:
 * structured log; Phase 4 wires email/push).
 */
import { logger } from '@/lib/server-logger';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { defaultKycProvider } from './providers/registry';
import { encryptSecret, getCredential } from './credentials';
import { isFreshTimestamp } from './providers/didit';
import type {
  KycEnvironment,
  KycInternalStatus,
  KycWebhookEnvelope,
} from './types';
import { mayTransition } from './types';

export type KycNotifier = (uid: string, from: KycInternalStatus, to: KycInternalStatus) => Promise<void>;
let notifier: KycNotifier | null = null;
export function setKycNotifier(fn: KycNotifier | null): void {
  notifier = fn;
}

/** Internal fan-out (log fallback). Public wrapper below for manual flows. */
async function notify(uid: string, from: KycInternalStatus, to: KycInternalStatus): Promise<void> {
  if (from === to) return;
  try {
    if (notifier) await notifier(uid, from, to);
    else logger.info('[kyc] status transition', { route: '/api/kyc', userId: uid, extra: { from, to } });

    // Transactional email dispatch (Downstream side-effect, failure is non-fatal)
    try {
      const { resolveTrustedUserProfile } = await import('@/lib/email/user-resolver');
      const { emailService } = await import('@/lib/email/service');
      const user = await resolveTrustedUserProfile(uid);
      if (user.email) {
        let template: 'KYC_STARTED' | 'KYC_IN_REVIEW' | 'KYC_VERIFIED' | 'KYC_REJECTED' | 'KYC_EXPIRED' | null = null;
        if (to === 'VERIFIED') template = 'KYC_VERIFIED';
        else if (to === 'REJECTED') template = 'KYC_REJECTED';
        else if (to === 'IN_REVIEW') template = 'KYC_IN_REVIEW';
        else if (to === 'EXPIRED') template = 'KYC_EXPIRED';
        else if (to === 'PENDING' && from === 'NOT_STARTED') template = 'KYC_STARTED';

        if (template) {
          await emailService.send({
            template,
            to: user.email,
            variables: {
              recipientName: user.displayName || undefined,
            },
            idempotencyKey: `kyc-${template.toLowerCase()}:${uid}`,
          });
        }
      }
    } catch (emailErr) {
      logger.warn('[kyc] transactional email dispatch failed (non-fatal)', {
        userId: uid,
        extra: { error: (emailErr as Error).message },
      });
    }
  } catch (err) {
    logger.warn('[kyc] notifier failed (non-fatal)', { route: '/api/kyc', userId: uid, extra: { err: (err as Error)?.message } });
  }
}

/** Public emitter for manual flows (admin review). No-op when unchanged. */
export async function emitKycTransition(uid: string, from: KycInternalStatus, to: KycInternalStatus): Promise<void> {
  await notify(uid, from, to);
}

export function kycEnv(): KycEnvironment {
  return process.env.KYC_ENVIRONMENT?.trim() === 'production' ? 'production' : 'sandbox';
}

interface KycKnobs {
  maxAttempts: number;
  cooldownHours: number;
  retentionDays: number;
}

async function loadKnobs(): Promise<KycKnobs> {
  const defaults = { maxAttempts: 3, cooldownHours: 24, retentionDays: 365 };
  try {
    const { data } = await supabaseAdmin.from('app_settings').select('key, value').in('key', [
      'kyc_max_attempts',
      'kyc_cooldown_hours',
      'kyc_retention_days',
    ]);
    const map = Object.fromEntries(((data ?? []) as Array<{ key: string; value: unknown }>).map((r) => [r.key, Number(r.value)]));
    return {
      maxAttempts: Number.isFinite(map.kyc_max_attempts) ? map.kyc_max_attempts : defaults.maxAttempts,
      cooldownHours: Number.isFinite(map.kyc_cooldown_hours) ? map.kyc_cooldown_hours : defaults.cooldownHours,
      retentionDays: Number.isFinite(map.kyc_retention_days) ? map.kyc_retention_days : defaults.retentionDays,
    };
  } catch {
    return defaults;
  }
}

export interface KycProfile {
  user_id: string;
  status: KycInternalStatus;
  tier: number;
  provider: string;
  current_session_id: string | null;
  verified_at: string | null;
  rejected_reason_code: string | null;
  attempts: number;
  last_attempt_at: string | null;
}

export async function ensureProfile(uid: string): Promise<KycProfile> {
  try {
    const { data } = await supabaseAdmin.from('kyc_profiles').select('*').eq('user_id', uid).maybeSingle();
    if (data) return data as KycProfile;
    const { data: created, error } = await supabaseAdmin
      .from('kyc_profiles')
      .upsert({ user_id: uid }, { onConflict: 'user_id' })
      .select('*')
      .maybeSingle();
    if (error || !created) throw new Error(error?.message ?? 'KYC_PROFILE_FAILED');
    return created as KycProfile;
  } catch (err) {
    // Supabase store degraded — return a default profile instead of throwing
    // KYC_STORE_UNAVAILABLE. The dashboard can still show "not started" and
    // the user can attempt verification (which will also degrade gracefully).
    logger.warn('[kyc] store degraded, returning default profile', {
      route: '/api/kyc',
      userId: uid,
      extra: { error: (err as Error)?.message },
    });
    return {
      user_id: uid,
      status: 'NOT_STARTED',
      tier: 0,
      provider: 'didit',
      current_session_id: null,
      verified_at: null,
      rejected_reason_code: null,
      attempts: 0,
      last_attempt_at: null,
    };
  }
}

/** Public status vocabulary for GET /api/kyc/status (additive — `status` keeps internal). */
export type KycPublicStatus =
  | 'not_started'
  | 'in_progress'
  | 'in_review'
  | 'approved'
  | 'declined'
  | 'expired'
  | 'unavailable';

export function toPublicStatus(internal: KycInternalStatus | string): KycPublicStatus {
  switch (internal) {
    case 'NOT_STARTED': return 'not_started';
    case 'PENDING': return 'in_progress';
    case 'IN_REVIEW': return 'in_review';
    case 'VERIFIED': return 'approved';
    case 'REJECTED': return 'declined';
    case 'EXPIRED': return 'expired';
    default:
      // Unknown provider/internal spelling → in_progress + logged by caller.
      return 'in_progress';
  }
}

/**
 * Map a Didit/provider throw to a clean code — never raw upstream text.
 * Pure (testable): 401/400 → config, 429 → rate-limited, abort/timeout → 504.
 */
export function mapDiditError(err: unknown): { code: string; status: number } {
  const msg = (err as Error)?.message ?? String(err);
  if (/DIDIT_UNAUTHORIZED/.test(msg)) return { code: 'KYC_PROVIDER_CONFIG', status: 503 };
  const m = msg.match(/DIDIT_SESSION_FAILED:\s*(\d{3})/);
  if (m) {
    const upstream = Number(m[1]);
    if (upstream === 429) return { code: 'KYC_RATE_LIMITED', status: 429 };
    if (upstream === 400 || upstream === 401) return { code: 'KYC_PROVIDER_CONFIG', status: 503 };
    return { code: 'KYC_PROVIDER_FAILED', status: 502 };
  }
  if (/DIDIT_DECISION_FAILED:\s*429/.test(msg)) return { code: 'KYC_RATE_LIMITED', status: 429 };
  if (/abort|timeout|timed out|AbortError|ECONNRESET|ENOTFOUND/i.test(msg)) return { code: 'KYC_PROVIDER_TIMEOUT', status: 504 };
  return { code: 'KYC_PROVIDER_FAILED', status: 502 };
}

// In-memory decision-refresh cache (per instance): status polling must not
// hammer Didit. A session is re-fetched at most once per window.
const DECISION_REFRESH_MS = 10 * 60_000;
const decisionRefreshAt = new Map<string, number>();

async function syncProfilesMirror(uid: string, status: KycInternalStatus, tier: number): Promise<void> {
  try {
    await supabaseAdmin.from('profiles').update({ kyc_status: status, kyc_tier: tier }).eq('firebase_uid', uid);
  } catch {
    // best-effort denormalization
  }
}

/** Legacy Firestore mirror: drives KycStatusBanner + profile rows untouched. */
async function syncFirestoreUser(uid: string, status: KycInternalStatus, tier: number, rejectionReason: string | null): Promise<void> {
  try {
    const { getAdminFirestore } = await import('@/lib/firebase-admin');
    const db = getAdminFirestore();
    if (!db) return;
    const legacy = status === 'VERIFIED' ? 'approved' : status === 'REJECTED' ? 'rejected' : status === 'EXPIRED' ? 'unverified' : 'pending';
    await db.collection('users').doc(uid).set(
      { kycStatus: legacy, kycTier: tier, rejectionReason, kycUpdatedAt: new Date() },
      { merge: true },
    );
  } catch {
    // best-effort mirror
  }
}

export interface StartResult {
  url: string;
  providerSessionId: string;
  alreadyVerified: boolean;
}

export class KycError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'KycError';
    this.code = code;
    this.status = status;
  }
}

/**
 * Open (or resume) a verification session for tier 1|2.
 * Attempt counting + cooldown enforced here; Didit-side vendor_data
 * idempotency means re-calls resume the open session instead of forking.
 */
export async function startVerification(
  uid: string,
  tierTarget: 1 | 2,
  opts: { callback?: string; sandboxScenario?: string } = {},
): Promise<StartResult> {
  const env = kycEnv();
  const knobs = await loadKnobs();
  const profile = await ensureProfile(uid);

  if (profile.status === 'VERIFIED' && profile.tier >= tierTarget) {
    return { url: '', providerSessionId: profile.current_session_id ?? '', alreadyVerified: true };
  }
  if (profile.attempts >= knobs.maxAttempts && profile.last_attempt_at) {
    const elapsedH = (Date.now() - new Date(profile.last_attempt_at).getTime()) / 3_600_000;
    if (elapsedH < knobs.cooldownHours) {
      throw new KycError('KYC_COOLDOWN', `Too many attempts. Retry in ${Math.ceil(knobs.cooldownHours - elapsedH)}h.`, 429);
    }
  }

  const [apiKey, workflowId] = await Promise.all([
    getCredential('didit', env, 'api_key'),
    getCredential('didit', env, tierTarget === 2 ? 'workflow_tier2' : 'workflow_tier1'),
  ]);
  if (!apiKey || !workflowId) throw new KycError('KYC_NOT_CONFIGURED', 'Verification is not configured yet.', 503);

  const provider = defaultKycProvider();
  const callback = opts.callback
    ?? (process.env.KYC_RETURN_URL?.trim() || `${process.env.NEXT_PUBLIC_APP_URL ?? 'https://eatalyft.cm'}/kyc/return`);
  let session;
  try {
    session = await provider.createSession(apiKey, {
      workflowId,
      vendorData: uid,
      callback,
      metadata: { tier: tierTarget, env },
      ...(opts.sandboxScenario && env === 'sandbox' ? { sandboxScenario: opts.sandboxScenario } : {}),
    });
  } catch (err) {
    const mapped = mapDiditError(err);
    throw new KycError(mapped.code, mapped.code === 'KYC_RATE_LIMITED'
      ? 'Too many verification requests. Please wait and retry.'
      : mapped.code === 'KYC_PROVIDER_TIMEOUT'
        ? 'The verification provider timed out. Please retry.'
        : mapped.code === 'KYC_PROVIDER_CONFIG'
          ? 'Verification is not configured correctly.'
          : 'Verification provider unreachable. Please retry.', mapped.status);
  }

  // Insert; Didit may return the already-open session (unique conflict → reuse,
  // no attempt consumed). upsert+ignoreDuplicates yields no row on conflict.
  const { data: inserted } = await supabaseAdmin
    .from('kyc_sessions')
    .upsert(
      {
        user_id: uid,
        provider: provider.id,
        provider_session_id: session.providerSessionId,
        workflow_id: workflowId,
        environment: env,
        provider_status: session.providerStatus,
        internal_status: 'PENDING',
        tier_target: tierTarget,
      },
      { onConflict: 'provider_session_id', ignoreDuplicates: true },
    )
    .select('id')
    .maybeSingle();
  const isNew = !!inserted;

  const nextAttempts = isNew ? profile.attempts + 1 : profile.attempts;
  const nextStatus: KycInternalStatus = profile.status === 'VERIFIED' ? 'VERIFIED' : 'PENDING';
  try {
    await supabaseAdmin.from('kyc_profiles').update({
      current_session_id: session.providerSessionId,
      status: nextStatus,
      attempts: nextAttempts,
      last_attempt_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('user_id', uid);
    await syncProfilesMirror(uid, nextStatus, profile.tier);
    await syncFirestoreUser(uid, nextStatus, profile.tier, profile.rejected_reason_code);
  } catch {
    // Supabase write degraded — session URL still returned; best-effort sync skipped.
  }

  return { url: session.url, providerSessionId: session.providerSessionId, alreadyVerified: false };
}

export interface KycStatusView {
  status: KycInternalStatus;
  /** Public vocabulary (additive — `status` keeps the internal enum). */
  publicStatus: KycPublicStatus;
  tier: number;
  attempts: number;
  verifiedAt: string | null;
  rejectedReasonCode: string | null;
  currentSession: { providerSessionId: string; providerStatus: string | null; tierTarget: number } | null;
  url: string | null;
}

export async function getKycStatus(uid: string): Promise<KycStatusView> {
  const profile = await ensureProfile(uid);
  let currentSession: KycStatusView['currentSession'] = null;
  if (profile.current_session_id) {
    try {
      const { data } = await supabaseAdmin
        .from('kyc_sessions')
        .select('provider_session_id, provider_status, tier_target')
        .eq('provider_session_id', profile.current_session_id)
        .maybeSingle();
      if (data) {
        const s = data as { provider_session_id: string; provider_status: string | null; tier_target: number };
        let providerStatus = s.provider_status;
        // Stale-state refresh (display only — the webhook owns transitions):
        // re-fetch the decision at most once per window while PENDING/IN_REVIEW.
        if ((profile.status === 'PENDING' || profile.status === 'IN_REVIEW')
          && Date.now() - (decisionRefreshAt.get(s.provider_session_id) ?? 0) > DECISION_REFRESH_MS) {
          decisionRefreshAt.set(s.provider_session_id, Date.now());
          try {
            const apiKey = await getCredential('didit', kycEnv(), 'api_key');
            if (apiKey) {
              const decision = await defaultKycProvider().getDecision(apiKey, s.provider_session_id);
              providerStatus = decision.providerStatus;
              try {
                await supabaseAdmin.from('kyc_sessions').update({ provider_status: providerStatus }).eq('provider_session_id', s.provider_session_id);
              } catch { /* best-effort */ }
            }
          } catch { /* Refresh is best-effort; stored state below is still served. */ }
        }
        currentSession = { providerSessionId: s.provider_session_id, providerStatus, tierTarget: s.tier_target };
      }
    } catch {
      // Supabase session fetch degraded — currentSession stays null.
    }
  }
  return {
    status: profile.status,
    publicStatus: toPublicStatus(profile.status),
    tier: profile.tier,
    attempts: profile.attempts,
    verifiedAt: profile.verified_at,
    rejectedReasonCode: profile.rejected_reason_code,
    currentSession,
    url: null,
  };
}

// ── Webhook application ──────────────────────────────────────────────────────

export interface WebhookOutcome {
  http: 200 | 400 | 401;
  duplicate?: boolean;
  transition?: { from: KycInternalStatus; to: KycInternalStatus };
  note?: string;
}

export async function applyWebhookEvent(
  rawBody: string,
  headers: Record<string, string | null>,
): Promise<WebhookOutcome> {
  const provider = defaultKycProvider();

  // Verify against BOTH environment secrets; the valid one pins the env.
  const [sandboxSecret, prodSecret] = await Promise.all([
    getCredential('didit', 'sandbox', 'webhook_secret'),
    getCredential('didit', 'production', 'webhook_secret'),
  ]);
  let method: 'v2' | 'raw' | 'simple' | null = null;
  let secretEnv: KycEnvironment | null = null;
  if (sandboxSecret) {
    const r = provider.verifySignature(rawBody, headers, sandboxSecret);
    if (r.valid) {
      method = r.method;
      secretEnv = 'sandbox';
    }
  }
  if (!method && prodSecret) {
    const r = provider.verifySignature(rawBody, headers, prodSecret);
    if (r.valid) {
      method = r.method;
      secretEnv = 'production';
    }
  }
  if (!method || !secretEnv) {
    logger.warn('[kyc] webhook signature rejected', { route: '/api/webhooks/didit' });
    return { http: 401, note: 'BAD_SIGNATURE' };
  }

  let envelope: KycWebhookEnvelope;
  try {
    envelope = provider.parseWebhook(JSON.parse(rawBody));
  } catch {
    return { http: 400, note: 'BAD_ENVELOPE' };
  }
  if (!isFreshTimestamp(envelope.timestamp)) {
    logger.warn('[kyc] webhook stale timestamp', { route: '/api/webhooks/didit' });
    return { http: 401, note: 'STALE_TIMESTAMP' };
  }
  if (envelope.environment !== secretEnv) {
    logger.warn('[kyc] webhook env mismatch', { route: '/api/webhooks/didit' });
    return { http: 401, note: 'ENV_MISMATCH' };
  }
  if (envelope.webhookType !== 'status.updated') {
    return { http: 200, note: 'IGNORED_TYPE' };
  }

  // Idempotency first: unique event_id insert wins the race.
  try {
    const { error } = await supabaseAdmin.from('kyc_webhook_events').insert({
      event_id: envelope.eventId,
      session_ref: envelope.sessionId,
      signature_valid: true,
      payload_enc: encryptSecret(rawBody),
    });
    if (error) throw new Error(error.message);
  } catch {
    return { http: 200, duplicate: true };
  }

  const finishEvent = async () => {
    try {
      await supabaseAdmin.from('kyc_webhook_events').update({ processed_at: new Date().toISOString() }).eq('event_id', envelope.eventId);
    } catch {
      // best-effort
    }
  };

  // Session match via OUR stored record (vendor_data is cross-check only).
  const { data: sessionRow } = await supabaseAdmin
    .from('kyc_sessions')
    .select('id, user_id, internal_status, tier_target, environment')
    .eq('provider_session_id', envelope.sessionId)
    .maybeSingle();
  if (!sessionRow) {
    logger.warn('[kyc] webhook for unknown session', { route: '/api/webhooks/didit' });
    await finishEvent();
    return { http: 200, note: 'UNKNOWN_SESSION' };
  }
  const session = sessionRow as { id: string; user_id: string; internal_status: KycInternalStatus; tier_target: number; environment: string };
  if (session.environment !== envelope.environment) {
    await finishEvent();
    return { http: 200, note: 'SESSION_ENV_MISMATCH' };
  }

  let internal = provider.mapStatus(envelope.status);
  const from = session.internal_status;
  if (!mayTransition(from, internal)) {
    logger.warn('[kyc] illegal downgrade refused', { route: '/api/webhooks/didit', userId: session.user_id });
    await finishEvent();
    return { http: 200, note: 'DOWNGRADE_REFUSED', transition: { from, to: from } };
  }

  // Confirm-before-grant: Simple-verified or decision-less VERIFIED → re-fetch.
  if (internal === 'VERIFIED' && (method === 'simple' || !envelope.hasDecision)) {
    try {
      const apiKey = await getCredential('didit', session.environment, 'api_key');
      if (!apiKey) throw new Error('no key');
      const decision = await provider.getDecision(apiKey, envelope.sessionId);
      internal = decision.internalStatus;
      if (!mayTransition(from, internal)) {
        await finishEvent();
        return { http: 200, note: 'DOWNGRADE_REFUSED', transition: { from, to: from } };
      }
    } catch {
      internal = 'IN_REVIEW'; // fail closed: hold for review, never grant on doubt
    }
  }

  await supabaseAdmin.from('kyc_sessions').update({
    provider_status: envelope.status,
    internal_status: internal,
    ...(internal === 'VERIFIED' || internal === 'REJECTED' || internal === 'EXPIRED'
      ? { completed_at: new Date().toISOString() }
      : {}),
  }).eq('id', session.id);

  const { data: profileRow } = await supabaseAdmin.from('kyc_profiles').select('*').eq('user_id', session.user_id).maybeSingle();
  const profile = (profileRow ?? null) as KycProfile | null;
  const prevStatus = profile?.status ?? 'NOT_STARTED';

  if (internal === 'VERIFIED') {
    const tier = Math.max(profile?.tier ?? 0, session.tier_target);
    await supabaseAdmin.from('kyc_profiles').update({
      status: 'VERIFIED',
      tier,
      verified_at: new Date().toISOString(),
      rejected_reason_code: null,
      updated_at: new Date().toISOString(),
    }).eq('user_id', session.user_id);
    await persistResults(session.user_id, session.id, envelope, session.environment);
    await syncProfilesMirror(session.user_id, 'VERIFIED', tier);
    await syncFirestoreUser(session.user_id, 'VERIFIED', tier, null);
    await notify(session.user_id, prevStatus, 'VERIFIED');
  } else if (internal === 'REJECTED') {
    await supabaseAdmin.from('kyc_profiles').update({
      status: 'REJECTED',
      rejected_reason_code: 'PROVIDER_DECLINED',
      updated_at: new Date().toISOString(),
    }).eq('user_id', session.user_id);
    await syncProfilesMirror(session.user_id, 'REJECTED', profile?.tier ?? 0);
    await syncFirestoreUser(session.user_id, 'REJECTED', profile?.tier ?? 0, 'PROVIDER_DECLINED');
    await notify(session.user_id, prevStatus, 'REJECTED');
  } else if (internal === 'EXPIRED') {
    // Expiry never demotes a VERIFIED tier silently: profile keeps tier,
    // status returns to PENDING so the user can re-verify (reverify knob).
    const keepVerified = prevStatus === 'VERIFIED';
    await supabaseAdmin.from('kyc_profiles').update({
      status: keepVerified ? 'VERIFIED' : 'EXPIRED',
      updated_at: new Date().toISOString(),
    }).eq('user_id', session.user_id);
    if (!keepVerified) {
      await syncProfilesMirror(session.user_id, 'EXPIRED', profile?.tier ?? 0);
      await syncFirestoreUser(session.user_id, 'EXPIRED', profile?.tier ?? 0, null);
      await notify(session.user_id, prevStatus, 'EXPIRED');
    }
  } else {
    // PENDING / IN_REVIEW progression (never touches tier).
    if (prevStatus !== 'VERIFIED') {
      await supabaseAdmin.from('kyc_profiles').update({ status: internal, updated_at: new Date().toISOString() }).eq('user_id', session.user_id);
      await syncProfilesMirror(session.user_id, internal, profile?.tier ?? 0);
      await syncFirestoreUser(session.user_id, internal, profile?.tier ?? 0, profile?.rejected_reason_code ?? null);
      await notify(session.user_id, prevStatus, internal);
    }
  }

  await finishEvent();
  return { http: 200, transition: { from: prevStatus, to: internal } };
}

async function persistResults(
  uid: string,
  sessionDbId: string,
  envelope: KycWebhookEnvelope,
  env: string,
): Promise<void> {
  try {
    const apiKey = await getCredential('didit', env, 'api_key');
    if (!apiKey) return;
    const decision = await defaultKycProvider().getDecision(apiKey, envelope.sessionId);
    const knobs = await loadKnobs();
    const retainedUntil = new Date(Date.now() + knobs.retentionDays * 86_400_000).toISOString();
    await supabaseAdmin.from('kyc_results').update({ is_current: false }).eq('user_id', uid).eq('is_current', true);
    await supabaseAdmin.from('kyc_results').insert({
      user_id: uid,
      session_id: sessionDbId,
      document_type: decision.documentType,
      issuing_country: decision.issuingCountry,
      full_name_enc: decision.fullName ? encryptSecret(decision.fullName) : null,
      dob_enc: decision.dob ? encryptSecret(decision.dob) : null,
      liveness_pass: decision.livenessPass,
      face_match_pass: decision.faceMatchPass,
      ip_check_pass: decision.ipCheckPass,
      aml_pass: decision.amlPass,
      address_pass: decision.addressPass,
      is_current: true,
      retained_until: retainedUntil,
    });
  } catch (err) {
    logger.warn('[kyc] results persist failed (non-fatal)', { route: '/api/webhooks/didit', userId: uid, extra: { err: (err as Error)?.message } });
  }
}
