/**
 * env.ts — push-ready typed environment registry + fail-fast validation.
 *
 * Single source of truth for env expectations in code (human registry: ENV-REGISTRY.md).
 *
 * Rules:
 *  - Placeholder values (`your-*`, `replace-*`, empty) count as MISSING.
 *  - Boot-critical keys are reported (loudly) at boot via reportBootEnv(), wired
 *    into instrumentation.ts (server boot only, skipped during `next build` via
 *    NEXT_PHASE). They are NOT fatal: an unconfigured key degrades only the
 *    routes that declare it via requireEnv(), which answer 503 + a stable code.
 *    A boot-time throw here previously 500'd every server-runtime route at once.
 *  - Feature keys (KYC/OTP/payments/...) never throw at boot — they report via
 *    envStatus() so /api/health/env + `npm run env:check` show per-subsystem state.
 *  - NEVER log or return raw values. Status surfaces names + booleans only.
 */
import { z } from 'zod';

export interface EnvSpec {
  /** Exact process.env name. */
  key: string;
  /** Where the value is consumed (file/route/service). */
  usedBy: string;
  /** Human purpose + where to obtain. */
  purpose: string;
  /** Boot-critical: missing/placeholder throws at server boot. */
  boot: boolean;
  /** Validation for non-empty values. */
  schema?: z.ZodTypeAny;
}

const minSecret = (n: number) => z.string().min(n, `must be ≥${n} chars — generate with: openssl rand -hex 32`);
const urlLike = z.string().regex(/^https?:\/\/.+/, 'must be an http(s) URL');

/** Values that mean "not configured". Case-insensitive prefix match. */
const PLACEHOLDER_PREFIXES = ['your-', 'replace-', 'changeme', 'example', 'xxx', 'todo', 'fixme', 'placeholder'];

export function isConfiguredValue(raw: string | undefined): boolean {
  const v = (raw ?? '').trim();
  if (!v) return false;
  const lower = v.toLowerCase();
  return !PLACEHOLDER_PREFIXES.some((p) => lower.startsWith(p));
}

export function readRaw(key: string): string | undefined {
  const v = process.env[key];
  return isConfiguredValue(v) ? v!.trim() : undefined;
}

/** Boot-critical keys — server cannot start without these (prod AND dev). */
export const BOOT_ENV: EnvSpec[] = [
  { key: 'SESSION_JWT_SECRET', usedBy: 'src/lib/auth/session.ts', purpose: 'HS256 for __eatalyft_session cookie (≥32 chars)', boot: true, schema: minSecret(32) },
  { key: 'AUTH_TOKEN_SECRET', usedBy: 'src/lib/auth/* (v2 tokens)', purpose: 'Signs v2 access/refresh tokens (≥32 chars)', boot: true, schema: minSecret(32) },
  { key: 'ADMIN_SECRET', usedBy: 'src/app/api/fx/*, scripts/*admin*', purpose: 'Admin header auth + FX fallback secret', boot: true, schema: minSecret(16) },
  { key: 'CRON_SECRET', usedBy: 'src/app/api/fx/refresh/route.ts, vercel.json', purpose: 'Bearer token for scheduled FX refresh', boot: true, schema: minSecret(16) },
  { key: 'NEXT_PUBLIC_APP_URL', usedBy: 'src/lib/site.ts, auth callbacks, OTP links', purpose: 'Canonical app origin, no trailing slash', boot: true, schema: urlLike },
  { key: 'DB_HOST', usedBy: 'src/lib/db/mysql.ts', purpose: 'MariaDB server hostname or 127.0.0.1', boot: true },
  { key: 'DB_PORT', usedBy: 'src/lib/db/mysql.ts', purpose: 'MariaDB TCP port (normally 3306)', boot: true, schema: z.string().regex(/^\\d{2,5}$/) },
  { key: 'DB_USERNAME', usedBy: 'src/lib/db/mysql.ts', purpose: 'MariaDB application user', boot: true },
  { key: 'DB_PASSWORD', usedBy: 'src/lib/db/mysql.ts', purpose: 'MariaDB application password (never log)', boot: true, schema: z.string().min(1) },
  { key: 'DB_DATABASE', usedBy: 'src/lib/db/mysql.ts', purpose: 'MariaDB application database name', boot: true },
];

/** Non-boot keys reported per subsystem by /api/health/env + env:check. */
export const FEATURE_ENV: EnvSpec[] = [
  // Firebase public (client)
  { key: 'NEXT_PUBLIC_FIREBASE_API_KEY', usedBy: 'src/lib/firebase.ts and Firebase Identity Toolkit auth routes', purpose: 'Firebase browser/API key (public identifier)', boot: false },
  { key: 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', usedBy: 'src/lib/firebase.ts', purpose: 'Firebase auth domain', boot: false },
  { key: 'NEXT_PUBLIC_FIREBASE_PROJECT_ID', usedBy: 'src/lib/firebase.ts', purpose: 'Firebase project ID', boot: false },
  { key: 'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET', usedBy: 'src/lib/firebase.ts', purpose: 'Firebase storage bucket', boot: false },
  { key: 'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', usedBy: 'src/lib/firebase.ts', purpose: 'FCM sender ID', boot: false },
  { key: 'NEXT_PUBLIC_FIREBASE_APP_ID', usedBy: 'src/lib/firebase.ts', purpose: 'Firebase web app ID', boot: false },
  { key: 'NEXT_PUBLIC_FIREBASE_DATABASE_URL', usedBy: 'src/lib/firebase-admin.ts', purpose: 'RTDB URL', boot: false },
  { key: 'NEXT_PUBLIC_FIREBASE_VAPID_KEY', usedBy: 'src/hooks/useLogin.ts', purpose: 'Web-push VAPID key (alias 1 of 2)', boot: false },
  { key: 'NEXT_PUBLIC_FCM_VAPID_KEY', usedBy: 'src/hooks/use-fcm.ts', purpose: 'Web-push VAPID key (alias 2 of 2 — unify, Phase 4)', boot: false },
  // Firebase admin (server)
  { key: 'FIREBASE_SERVICE_ACCOUNT_KEY', usedBy: 'src/lib/firebase-admin.ts', purpose: 'Service-account JSON (preferred)', boot: false },
  { key: 'FIREBASE_PROJECT_ID', usedBy: 'src/lib/firebase-admin.ts', purpose: 'Admin init field alt (with EMAIL+KEY)', boot: false },
  { key: 'FIREBASE_CLIENT_EMAIL', usedBy: 'src/lib/firebase-admin.ts', purpose: 'Admin init field alt', boot: false },
  { key: 'FIREBASE_PRIVATE_KEY', usedBy: 'src/lib/firebase-admin.ts', purpose: 'Admin init field alt', boot: false },
  { key: 'FB_PROJECT_ID', usedBy: 'src/lib/firebase-admin.ts', purpose: 'Legacy alias of FIREBASE_PROJECT_ID', boot: false },
  { key: 'FB_CLIENT_EMAIL', usedBy: 'src/lib/firebase-admin.ts', purpose: 'Legacy alias of FIREBASE_CLIENT_EMAIL', boot: false },
  { key: 'FB_PRIVATE_KEY', usedBy: 'src/lib/firebase-admin.ts', purpose: 'Legacy alias of FIREBASE_PRIVATE_KEY', boot: false },
  // Firestore database ID (NOT the RTDB URL). Project studio-5970129460-290fb
  // has exactly one database, `(default)` (STANDARD), which is also the SDK
  // default. The ID is still passed explicitly everywhere so that the target is
  // never inferred and cannot drift via an environment override.
  { key: 'FIREBASE_DATABASE_ID', usedBy: 'src/lib/firebase/database-id.ts', purpose: 'Firestore database id (server-side); live DB is `(default)`', boot: false },
  { key: 'NEXT_PUBLIC_FIREBASE_DATABASE_ID', usedBy: 'NOT WIRED - browser code reads the FIRESTORE_DATABASE_ID constant instead', purpose: 'Reserved for browser-side overrides; currently unused', boot: false },
  { key: 'EXPO_PUBLIC_FIREBASE_DATABASE_ID', usedBy: 'mobile/shared/firebase.ts, apps/eatalyft-realtor', purpose: 'Mobile Firestore database id ((default))', boot: false },
  // Notch Pay (single gateway — MTN/Orange/cards/wallets)
  { key: 'NOTCHPAY_PUBLIC_KEY', usedBy: 'src/lib/notchpay-service.ts', purpose: 'Notch Pay public key (Authorization header); sandbox vs live per env', boot: false },
  { key: 'NOTCHPAY_PRIVATE_KEY', usedBy: 'src/lib/notchpay-service.ts (transfers only)', purpose: 'Notch Pay private key (X-Grant for payouts); needs whitelisted egress IP', boot: false },
  { key: 'NOTCHPAY_WEBHOOK_HASH', usedBy: 'src/app/api/webhook/notchpay (x-notch-signature)', purpose: 'Notch webhook hash key (HMAC-SHA256 of raw body); sandbox vs live per env', boot: false },
  { key: 'NOTCHPAY_API_BASE', usedBy: 'src/lib/notchpay-service.ts', purpose: 'Override Notch API base (default https://api.notchpay.co)', boot: false },
  { key: 'FX_QUOTE_SECRET', usedBy: 'src/lib/fx/quotes.ts', purpose: 'HMAC for FX quotes (falls back to ADMIN_SECRET)', boot: false, schema: minSecret(16) },
  // KYC / vault
  { key: 'KYC_MASTER_KEY', usedBy: 'src/lib/kyc/credentials.ts', purpose: 'AES-256-GCM vault master key — lose it = re-enter vault', boot: false, schema: minSecret(16) },
  { key: 'DIDIT_API_KEY', usedBy: 'src/lib/kyc/* (vault fallback)', purpose: 'Didit API key', boot: false },
  { key: 'KYC_WORKFLOW_TIER1', usedBy: 'src/lib/kyc/* (vault fallback)', purpose: 'Tier-1 workflow UUID (alt: DIDIT_WORKFLOW_ID)', boot: false },
  { key: 'DIDIT_WORKFLOW_ID', usedBy: 'src/lib/kyc/* (vault fallback)', purpose: 'Alt name for tier-1 workflow', boot: false },
  { key: 'KYC_WORKFLOW_TIER2', usedBy: 'src/lib/kyc/* (vault fallback)', purpose: 'Tier-2 workflow UUID', boot: false },
  { key: 'DIDIT_WEBHOOK_SECRET', usedBy: 'src/app/api/webhooks/didit', purpose: 'Didit HMAC secret', boot: false },
  { key: 'KYC_ENVIRONMENT', usedBy: 'src/lib/kyc/service.ts', purpose: 'sandbox | production', boot: false },
  // OTP / WhatsApp
  { key: 'WHATSAPP_SYSTEM_USER_TOKEN', usedBy: 'src/lib/otp/channels.ts', purpose: 'Meta System User token', boot: false },
  { key: 'WHATSAPP_PHONE_NUMBER_ID', usedBy: 'src/lib/otp/channels.ts', purpose: 'Meta phone number ID', boot: false },
  { key: 'WHATSAPP_BUSINESS_ACCOUNT_ID', usedBy: 'src/lib/otp/*', purpose: 'WABA ID', boot: false },
  { key: 'WHATSAPP_APP_SECRET', usedBy: 'src/app/api/webhooks/whatsapp', purpose: 'Meta app secret (alt: META_APP_SECRET)', boot: false },
  { key: 'META_APP_SECRET', usedBy: 'src/app/api/webhooks/whatsapp', purpose: 'Alt name for Meta app secret', boot: false },
  { key: 'WEBHOOK_VERIFY_TOKEN', usedBy: 'src/app/api/webhooks/whatsapp', purpose: 'Meta webhook verify token', boot: false },
  { key: 'WHATSAPP_ADMIN_NUMBER', usedBy: 'src/lib/otp/*', purpose: 'E.164 admin number for OTP alerts', boot: false },
  // NOTE: Twilio (TWILIO_*) was removed. The only caller was the dead
  // src/api/whatsapp/twilio.ts, which sat outside src/app/ and was never
  // routed. Live WhatsApp delivery is Meta Cloud API via src/lib/meta-whatsapp.ts.
  // Payments
  { key: 'MESOMB_APPLICATION_KEY', usedBy: 'src/lib/mesomb-service.ts', purpose: 'MeSomb application key', boot: false },
  { key: 'MESOMB_ACCESS_KEY', usedBy: 'src/lib/mesomb-service.ts', purpose: 'MeSomb access key', boot: false },
  { key: 'MESOMB_SECRET_KEY', usedBy: 'src/lib/mesomb-service.ts', purpose: 'MeSomb secret (HMAC)', boot: false },
  { key: 'MESOMB_WEBHOOK_SECRET', usedBy: 'src/app/api/webhooks/mesomb', purpose: 'MeSomb webhook HMAC', boot: false },
  // Fapshi (replaces Notch Pay as primary provider)
  { key: 'FAPSHI_ENV', usedBy: 'src/lib/payments/providers/fapshi-provider.ts', purpose: 'sandbox | live', boot: false },
  { key: 'FAPSHI_COLLECT_API_USER', usedBy: 'src/lib/payments/providers/fapshi-provider.ts', purpose: 'Fapshi Collections API user', boot: false },
  { key: 'FAPSHI_COLLECT_API_KEY', usedBy: 'src/lib/payments/providers/fapshi-provider.ts', purpose: 'Fapshi Collections API key', boot: false },
  { key: 'FAPSHI_PAYOUT_API_USER', usedBy: 'src/lib/payments/providers/fapshi-provider.ts', purpose: 'Fapshi Payouts/Disbursements API user', boot: false },
  { key: 'FAPSHI_PAYOUT_API_KEY', usedBy: 'src/lib/payments/providers/fapshi-provider.ts', purpose: 'Fapshi Payouts/Disbursements API key', boot: false },
  { key: 'FAPSHI_WEBHOOK_SECRET', usedBy: 'src/app/api/payments/webhooks/fapshi/*, src/lib/payments/providers/fapshi-provider.ts', purpose: 'Fapshi webhook secret (x-wh-secret header)', boot: false },
  { key: 'PAYMENT_PROVIDER', usedBy: 'src/lib/payments/router.ts', purpose: 'fapshi | notchpay | mesomb', boot: false },
  // Realtime / misc servers
  { key: 'WEBSOCKET_SECRET', usedBy: 'server/websocket.*', purpose: 'WS handshake HMAC', boot: false },
  { key: 'NEXT_PUBLIC_WS_URL', usedBy: 'src/lib/socket.ts', purpose: 'WS origin', boot: false },
  { key: 'INTERNAL_SERVICE_KEY', usedBy: 'internal API x-service-key', purpose: 'Service-to-service auth', boot: false },
  // Email / maps / captcha / AI / storage
  { key: 'MAILGUN_API_KEY', usedBy: 'src/lib/mail/mailgun.ts', purpose: 'Mailgun sending', boot: false },
  { key: 'MAILGUN_DOMAIN', usedBy: 'src/lib/mail/mailgun.ts', purpose: 'Sending domain', boot: false },
  { key: 'NEXT_PUBLIC_GOOGLE_MAPS_API_KEY', usedBy: 'maps components', purpose: 'Maps JS key (referrer-restricted)', boot: false },
  { key: 'RECAPTCHA_SECRET_KEY', usedBy: 'captcha verify', purpose: 'reCAPTCHA secret', boot: false },
  { key: 'NEXT_PUBLIC_RECAPTCHA_SITE_KEY', usedBy: 'captcha client', purpose: 'reCAPTCHA site key', boot: false },
  { key: 'GOOGLE_GENAI_API_KEY', usedBy: 'AI features', purpose: 'Google AI Studio key', boot: false },
  { key: 'AWS_ACCESS_KEY_ID', usedBy: 'S3 storage lib', purpose: 'KYC docs bucket access', boot: false },
  { key: 'AWS_SECRET_ACCESS_KEY', usedBy: 'S3 storage lib', purpose: 'KYC docs bucket secret', boot: false },
  { key: 'AWS_S3_BUCKET', usedBy: 'S3 storage lib', purpose: 'Uploads bucket', boot: false },
  { key: 'S3_BUCKET_NAME', usedBy: 'src/lib/health-checker.ts', purpose: 'Alias of AWS_S3_BUCKET (unify, Phase 4)', boot: false },
  // Unified notifications push (ENV-REGISTRY.md §15)
  { key: 'NEXT_PUBLIC_VAPID_PUBLIC_KEY', usedBy: 'src/lib/push-web.ts', purpose: 'Web Push app-server key (browser alias)', boot: false },
  { key: 'VAPID_PUBLIC_KEY', usedBy: 'src/lib/notify/webpush.ts', purpose: 'Web Push app-server key (server alias)', boot: false },
  { key: 'VAPID_PRIVATE_KEY', usedBy: 'src/lib/notify/webpush.ts', purpose: 'VAPID private key — signs push JWTs', boot: false },
  { key: 'VAPID_SUBJECT', usedBy: 'src/lib/notify/webpush.ts', purpose: 'mailto: contact for push services', boot: false },
  { key: 'EXPO_ACCESS_TOKEN', usedBy: 'src/lib/notify/expo-push.ts', purpose: 'Expo Push Service token', boot: false },
  { key: 'NOTIFY_DEFAULT_LOCALE', usedBy: 'notify service', purpose: 'en | fr fallback locale', boot: false },
];

export const ALL_ENV: EnvSpec[] = [...BOOT_ENV, ...FEATURE_ENV];

export interface EnvIssue {
  key: string;
  usedBy: string;
  purpose: string;
}

export interface EnvKeyStatus {
  key: string;
  configured: boolean;
  boot: boolean;
  usedBy: string;
  purpose: string;
}

/** All boot-critical keys that are missing or placeholder. Names + metadata only. */
export function missingBootEnv(): EnvIssue[] {
  const out: EnvIssue[] = [];
  for (const spec of BOOT_ENV) {
    const raw = process.env[spec.key];
    if (!isConfiguredValue(raw)) {
      out.push({ key: spec.key, usedBy: spec.usedBy, purpose: spec.purpose });
      continue;
    }
    if (spec.schema) {
      const parsed = spec.schema.safeParse(raw!.trim());
      if (!parsed.success) out.push({ key: spec.key, usedBy: spec.usedBy, purpose: `${spec.purpose} — invalid: ${parsed.error.issues[0]?.message}` });
    }
  }
  return out;
}

/** One `MISSING_ENV: ...` line per issue. Names + metadata only, never values. */
export function formatEnvIssues(missing: EnvIssue[]): string[] {
  return missing.map((m) => `MISSING_ENV: ${m.key} (used by: ${m.usedBy}, purpose: ${m.purpose})`);
}

/**
 * Fail fast at server boot. Throws a single aggregated error in the exact format:
 *   MISSING_ENV: KEY (used by: ..., purpose: ...)
 * one line per missing key. Never includes values.
 *
 * NOTE: deliberately NOT called from instrumentation.ts any more. Throwing here
 * aborted every server-runtime route site-wide (one missing key took down FX,
 * auth/session and /api/health/env alike). Use reportBootEnv() at boot and
 * requireEnv() per route instead.
 */
export function assertBootEnv(): void {
  const missing = missingBootEnv();
  if (missing.length === 0) return;
  throw new Error(`Environment not push-ready:\n${formatEnvIssues(missing).join('\n')}`);
}

export interface BootEnvReport {
  ok: boolean;
  missing: EnvIssue[];
  lines: string[];
  /** Single stable token for logs/alerts, e.g. `MISSING_ENV:CRON_SECRET`. */
  code: string | null;
}

/**
 * Non-throwing boot report. Used by instrumentation so a missing key is loud in
 * logs but no longer fatal to the whole runtime.
 */
export function reportBootEnv(): BootEnvReport {
  const missing = missingBootEnv();
  return {
    ok: missing.length === 0,
    missing,
    lines: formatEnvIssues(missing),
    code: missing.length === 0 ? null : `MISSING_ENV:${missing.map((m) => m.key).join(',')}`,
  };
}

/** The subset of `keys` that is missing/placeholder/invalid. Empty = all good. */
export function missingEnvFor(keys: readonly string[]): EnvIssue[] {
  return missingBootEnv().filter((m) => keys.includes(m.key));
}

/**
 * Scoped guard for a single route. Returns null when the route's own keys are
 * present, otherwise an issue list the caller turns into a 503 + stable code.
 * Lets one unconfigured key degrade exactly the routes that need it, instead of
 * every dynamic route on the deployment.
 */
export function requireEnv(keys: readonly string[]): EnvIssue[] | null {
  const missing = missingEnvFor(keys);
  return missing.length === 0 ? null : missing;
}

/** Stable, client-safe code for a 503 body. Never leaks key values. */
export function envIssueCode(missing: EnvIssue[]): string {
  return `MISSING_ENV:${missing.map((m) => m.key).join(',')}`;
}

/** Full snapshot for /api/health/env + env:check. Names + booleans only, never values. */
export function envStatus(): { ok: boolean; missingBoot: EnvIssue[]; keys: EnvKeyStatus[] } {
  const missing = missingBootEnv();
  return {
    ok: missing.length === 0,
    missingBoot: missing,
    keys: ALL_ENV.map((s) => ({
      key: s.key,
      configured: isConfiguredValue(process.env[s.key]),
      boot: s.boot,
      usedBy: s.usedBy,
      purpose: s.purpose,
    })),
  };
}
