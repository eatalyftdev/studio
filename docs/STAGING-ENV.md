# Historical Staging / Preview Environment Audit

> **Historical snapshot — 2026-10-19.** This document records an earlier Vercel/Supabase staging investigation. It is not the current deployment or data-isolation specification. Its Supabase-first assumptions and its earlier recommendation not to use a staging subdomain are superseded by [STAGING-ISOLATION-AND-ACCEPTANCE.md](./STAGING-ISOLATION-AND-ACCEPTANCE.md). The currently approved web staging hostname is `staging.eatalyft.cm`; the approved architecture uses the VPS release flow and isolated Firebase staging data stores. Do not use this historical document as a provisioning checklist.

Scope of the historical checks below: Vercel **Preview** and **Development** deployments.

Verified: 2026-10-19 on `security/interim-admin-guards` (`a6d1bb6d`) with a
local Firebase Auth/Firestore emulator. The temporary emulator hook used for
the browser checks was reverted and is **not** part of the branch.

The staging Supabase project was created after those probes. The build and UI
results below used a deliberately unreachable Supabase target, so they test
degradation, not the new staging project. See §1 and §2.

---

## 1. Staging Supabase project

Created 2026-10-19T21:15Z in organization `dev` with default project settings
(no paid add-ons requested), region `eu-west-2`, to replace the dummy target
used during the first verification run.

| Field | Value |
| --- | --- |
| Name | `eatalyft-staging` |
| Project ref | `mtimlkzgzlbvjqyyasrf` |
| Dashboard | `https://supabase.com/dashboard/project/mtimlkzgzlbvjqyyasrf` |
| API URL | `https://mtimlkzgzlbvjqyyasrf.supabase.co` |
| Postgres | 17.11 |
| Status | `ACTIVE_HEALTHY` |
| Public tables | **0** (schema not applied yet) |

### 1.1 Environment values

Key values are deliberately not stored in this document. Put them in the
Vercel Preview/Development scopes and the team password manager.

| Variable | Staging value / source |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://mtimlkzgzlbvjqyyasrf.supabase.co` |
| `SUPABASE_URL` | Same URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Legacy `anon` JWT from the staging project |
| `SUPABASE_ANON_KEY` | Same legacy `anon` JWT (server anon client) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` key (optional; the app still reads the anon key) |
| `SUPABASE_SERVICE_ROLE_KEY` | Legacy `service_role` JWT; server-only, never `NEXT_PUBLIC_` |
| `SUPABASE_PROJECT_ID` | `mtimlkzgzlbvjqyyasrf` |
| `SUPABASE_DB_URL` / `DATABASE_URL` | Session pooler, see below |

The generated database password is in the password manager (and in the
session-local file named in §1.4). Do not commit it.

Pooler connection (session mode, for migrations and the raw `pg` pool):

```text
host=aws-0-eu-west-2.pooler.supabase.com
port=5432
user=postgres.mtimlkzgzlbvjqyyasrf
database=postgres
sslmode=require
password=<staging database password>
```

The legacy JWT `anon` / `service_role` keys are used for compatibility with
the current `@supabase/supabase-js` call sites. The publishable/secret keys
exist on the project but the app has not been migrated to them.

### 1.2 Verified

| Check | Result |
| --- | --- |
| `GET /auth/v1/health` with the staging anon key | 200, GoTrue `v2.197.0` |
| SQL through `supabase db query --linked --project-ref mtimlkzgzlbvjqyyasrf` | connected as `postgres`; Postgres 17.11 |
| Session-pooler connection from `pg` | connected as `postgres`; `select 1` succeeded |
| Service-role REST `GET /rest/v1/profiles` | 404 `PGRST205` (expected: table does not exist yet) |

### 1.3 Not configured yet

- **Vercel scopes:** the Vercel CLI is logged out in this session, so Preview
  and Development were not updated. Add the values above before the next
  deployment; changing `NEXT_PUBLIC_*` requires a new build.
- **Schema:** the project is empty. Do **not** run `supabase db push` against
  `supabase/migrations/` as-is: 37 of the 74 files are `*_reverse` teardown
  scripts and the CLI would apply them as migrations. The generated
  `supabase/schema/000_master_schema.sql` is also stale (24 sources, ends at
  `20261001`). Build a forward-only migration set first.
- **Auth URLs:** set Site URL and redirect URLs once the staging hostname is
  known. Do not use a staging subdomain of `eatalyft.cm`.
- **Idle pause:** if the organization is on the Free plan, the project pauses
  after inactivity; unpause it before a Preview verification run.

### 1.4 Session-local credentials

For this session only, the key set was written outside the repository to:

```text
C:\Users\Zayne\AppData\Local\Temp\opencode\eatalyft-staging.env
```

It is ACL-restricted and is not tracked by git. Move the values into the
password manager/Vercel and delete the temporary file when done.

---

## 2. Verification results

### Build

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | exit 0 |
| Guard unit tests (`tests/admin-route-guards.test.ts`, `tests/admin-guard.test.ts`) | 7/7 pass |
| `next build` compile | 393/393 static pages generated (~19 min with `cpus: 1` and 4 GB heap) |
| `node build-with-timing.mjs` | **exit 1** at the post-build sourcemap guard |
| Boot of the compiled output (`next start`) | ready in 23.1 s |

The compile and page generation succeed with optional keys blank (required
keys were set to staging placeholders or the local emulators). The pipeline then fails
**by design** at `verify-no-sourcemaps.mjs` because `SENTRY_AUTH_TOKEN`,
`SENTRY_ORG`, and `SENTRY_PROJECT` were blank: Sentry cannot upload, the local
`.map` files are deliberately not deleted, and the guard refuses to ship them.
So:

- the app code **builds** with blanks;
- the **official build pipeline does not pass** with Sentry build credentials
  blank;
- set the three Sentry build variables in the Preview scope, or accept that
  every Preview build exits 1 at the guard.

This is the only build-time hard failure encountered. It is not a runtime
failure.

### Boot and HTTP probes

Run with blank gateway/KYC/WhatsApp/email/AI/storage/push keys, a deliberately
unreachable Supabase target (the staging project did not exist yet), and the
Firebase emulators:

| Probe | Result |
| --- | --- |
| `/` | 200 |
| `/admin/dashboard` | 200 |
| `/api/health/env` | 200, `ok: true`, `missingBoot: []` |
| `POST /api/admin/db-setup` (production) | **404** |
| `GET /api/admin/migration-status` no credentials | 401 |
| `GET /api/admin/migration-status` customer token | **403** |
| `GET /api/admin/migration-status` admin token | **404** |
| `GET /api/admin/users/search` customer token | **403** |
| `GET /api/admin/users/search` admin token | 500 (unreachable Supabase `fetch failed`) |

### Admin UI (Playwright, production build + emulators)

| Flow | Result |
| --- | --- |
| Admin logs in at `/admin/login` | redirected to `/admin/dashboard`; admin shell and navigation render; no "access denied" text |
| Admin session cookie | present (`__eatalyft_session`) |
| Customer logs in at `/user/login` | session created (email verification gate may redirect to `/verify-email`) |
| Customer opens `/admin/dashboard` | redirected to `/unauthorized`, "ERROR 403 Access Denied" |
| Customer calls `/api/admin/users/search` | 403 |

### Admin UI (`next dev` + emulators)

The same flows were repeated against `next dev`:

| Flow | Result |
| --- | --- |
| Admin login | `/admin/dashboard`; admin shell renders; no "verifying access" or denial text; session cookie present |
| Customer login | session cookie created |
| Customer opens `/admin/dashboard` | `/unauthorized`, "ERROR 403 Access Denied" |
| Customer calls `/api/admin/users/search` | 403 |

Dev-mode timings on this machine are not a staging performance signal: the
first compile of a route took ~110 s, and `/api/auth/me` / `/api/auth/session`
took 20–40 s on first use. The production build served the same flows normally.

### What breaks with blanks (observed)

| Missing area | Observable effect |
| --- | --- |
| Sentry build credentials | pipeline exit 1 at the sourcemap guard (see above) |
| Unreachable/mismatched Supabase target | `[supabase] TARGET MISMATCH` at boot; admin user search → 500 |
| Reachable staging project, empty schema | `PGRST205` / relation-not-found on data routes until migrations are applied |
| Redis / Upstash | `[redis] ... max retries per request` on FX keys; pages still render |
| Payments (Notch Pay / MeSomb) | checkout/payout calls fail or simulate; no live money movement |
| KYC (Didit) | KYC start/status endpoints unavailable |
| WhatsApp / Meta | WhatsApp OTP channel and webhook unavailable |
| Mailgun | transactional email not sent |
| Maps / reCAPTCHA | maps do not render; captcha verification fails |
| AI (Gemini/Genie) | AI features return errors/empty results |
| S3 / AWS | KYC document and file uploads fail |
| Web Push / FCM / Expo | push registration and delivery unavailable |
| `NEXT_PUBLIC_WS_URL` | client falls back to same-origin/polling; no realtime socket |
| `INTERNAL_SERVICE_KEY` | internal `x-service-key` calls return 401 |
| `TICKET_QR_SECRET` | ticket/manifest QR signing returns null |
| `DATABASE_URL` / `SUPABASE_DB_URL` | legacy Postgres and migration tooling unavailable |

The new staging project is reachable, but it is not wired into Preview yet and
has zero public tables. Re-run the probes after the Preview environment points
at it and the forward-only schema has been applied; until then, expect
`PGRST205` on data routes rather than the old `TARGET MISMATCH`.

`/api/health/env` reports 26/70 registry keys configured in the blank run and
lists every unconfigured key by name (never by value).

---

## 3. Required in Preview / Development

These are needed for the auth path, the build, or the admin surface. "Required"
means the feature is broken without it; boot itself is non-fatal for most
feature keys (the app reports and degrades).

| Key | Why / if missing |
| --- | --- |
| `SESSION_JWT_SECRET` | HS256 signing for `__eatalyft_session`; >=32 chars. Missing → `/api/auth/session` 503; rotating forces re-login. |
| `AUTH_TOKEN_SECRET` | Signs v2 access/refresh tokens; >=32 chars. Missing → v2 auth 503. |
| `ADMIN_SECRET` | Admin header auth, FX fallback, and the OTP storage pepper; >=16 chars. Missing → boot warning, admin/FX/OTP paths degrade. Use a Preview-only value. |
| `CRON_SECRET` | Bearer token for the scheduled FX refresh; >=16 chars. |
| `NEXT_PUBLIC_APP_URL` | Canonical origin for links, callbacks, and OTP. Must be the Preview/staging URL, not production. |
| `NEXT_PUBLIC_APEX_DOMAIN` | URL/subdomain redirect logic only. It must **not** be used as the cookie domain; the current cookie code still reads it and breaks Preview login (§6.1). |
| `COOKIE_DOMAIN` | **Planned, not read by the code yet.** Production `.eatalyft.cm`; unset in Preview/Development (host-only cookie). See `docs/COOKIE-DOMAIN-DESIGN.md`; needs auth-code approval. |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser Supabase client (boot key). Staging: `https://mtimlkzgzlbvjqyyasrf.supabase.co`. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser Supabase anon key (boot key, >=20 chars). Staging: legacy `anon` key. |
| `SUPABASE_URL` | Server Supabase clients (boot key). Staging: same URL. |
| `SUPABASE_ANON_KEY` | Server anon client (`src/lib/supabase-server.ts`). Staging: same legacy `anon` key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server admin routes; bypasses RLS (boot key, >=20 chars). Server-only. |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase browser config; client login fails without it. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase browser config. |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase browser config. |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase browser config. |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase browser config / FCM. |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase browser config / storage. |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | Preferred server Admin SDK credential. Without it (or the three fields below) ID-token verification fails → `/api/auth/session` and admin guards unavailable. Server-only. |
| `FIREBASE_PROJECT_ID` | Admin SDK fallback field when `FIREBASE_SERVICE_ACCOUNT_KEY` is not used. |
| `FIREBASE_CLIENT_EMAIL` | Admin SDK fallback field. |
| `FIREBASE_PRIVATE_KEY` | Admin SDK fallback field. Server-only. |
| `SENTRY_AUTH_TOKEN` | Build-time sourcemap upload credential. Blank → build pipeline exit 1. |
| `SENTRY_ORG` | Build-time Sentry org. |
| `SENTRY_PROJECT` | Build-time Sentry project. |
| `PAYMENT_SIMULATION` | Set `true` in Preview. Prevents live gateway calls; also required if gateway keys are blank. |
| `ADMIN_UID` | Designated super-admin UID. Without it, admin access relies on a seeded `admins/{uid}` document or a role custom claim. |

`FIREBASE_SERVICE_ACCOUNT_KEY` and the `FIREBASE_*` private fields are
alternatives: set the single JSON key **or** the project/client/private-key
triplet. `FB_*` aliases are legacy and are not needed when `FIREBASE_*` is set.

---

## 4. Can be blank (feature degrades)

These keys are safe to leave unset in Preview/Development. The app boots, the
admin/customer auth path works, and the affected feature fails only when used.

| Area | Keys | If blank |
| --- | --- | --- |
| Firebase optional | `NEXT_PUBLIC_FIREBASE_DATABASE_URL`, `NEXT_PUBLIC_FIREBASE_VAPID_KEY`, `NEXT_PUBLIC_FCM_VAPID_KEY`, `FIREBASE_DATABASE_ID` | RTDB, web-push, FCM unavailable; Firestore uses the `(default)` database. |
| Notch Pay | `NOTCHPAY_PUBLIC_KEY`, `NOTCHPAY_PRIVATE_KEY`, `NOTCHPAY_WEBHOOK_HASH`, `NOTCHPAY_API_BASE` | Card/mobile-money checkout and payouts unavailable or simulated (`PAYMENT_SIMULATION=true`); webhook signature cannot be verified. |
| MeSomb | `MESOMB_APPLICATION_KEY`, `MESOMB_ACCESS_KEY`, `MESOMB_SECRET_KEY`, `MESOMB_WEBHOOK_SECRET` | MeSomb payments simulate; webhook verification unavailable. |
| FX | `FX_QUOTE_SECRET`, `FX_ECB_URL`, `FX_ECB_DISABLED` | Quotes fall back to `ADMIN_SECRET`; ECB refresh uses its default/disabled path. |
| KYC / Didit | `KYC_MASTER_KEY`, `DIDIT_API_KEY`, `KYC_WORKFLOW_TIER1`, `DIDIT_WORKFLOW_ID`, `KYC_WORKFLOW_TIER2`, `DIDIT_WEBHOOK_SECRET`, `KYC_ENVIRONMENT` | KYC start/status/webhooks unavailable; vault credentials cannot be decrypted. If enabled, `KYC_ENVIRONMENT` must be `sandbox`. |
| WhatsApp / OTP | `WHATSAPP_SYSTEM_USER_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_APP_SECRET`, `META_APP_SECRET`, `WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_ADMIN_NUMBER`, `OTP_INTEGRITY_PACKAGES`, `PHONE_NUMBER_ID` | WhatsApp OTP delivery and inbound webhook unavailable. OTP hashing still works because it falls back to `ADMIN_SECRET`. `PHONE_NUMBER_ID` is a legacy alias. |
| Realtime | `WEBSOCKET_SECRET`, `NEXT_PUBLIC_WS_URL`, `WS_INTERNAL_URL`, `WS_PORT` | No dedicated WebSocket server; client uses its polling/same-origin fallback. Vercel does not host the `server/websocket.*` process. |
| Internal | `INTERNAL_SERVICE_KEY`, `JARVIS_SERVICE_KEY`, `EATALYFT_API_KEY`, `JARVIS_URL`, `JARVIS_BRIDGE_URL`, `JARVIS_LOG_PERSIST` | Internal service calls return 401; Jarvis bridge unavailable. |
| Email | `MAILGUN_API_KEY`, `MAILGUN_DOMAIN` | Transactional email is not sent. |
| Maps | `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Map components do not render. |
| Captcha | `RECAPTCHA_SECRET_KEY`, `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Captcha verification fails; signup/contact flows that require it are blocked. |
| AI | `GOOGLE_GENAI_API_KEY`, `GEMINI_API_KEY`, `ELYFT_AI_MODEL`, `ELYFT_MAX_TOKENS` | AI features return errors or empty results; model defaults apply. |
| Storage | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_BUCKET`, `S3_BUCKET_NAME` | KYC/document uploads fail. `S3_BUCKET_NAME` is an alias of `AWS_S3_BUCKET`. |
| Web Push | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `EXPO_ACCESS_TOKEN` | Browser/mobile push registration and delivery unavailable. |
| Redis | `REDIS_URL`, `REDIS_PASSWORD`, `REDIS_TLS`, `REDIS_REGION`, `REDIS_KEY_PREFIX`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_PER_USER` | Rate limiting and distributed caching fall back or fail per call; FX cache logs retry errors. |
| Sentry runtime | `NEXT_PUBLIC_SENTRY_DSN` | No client error reporting (build credentials are separate and required). |
| Tickets / manifests | `TICKET_QR_SECRET`, `MANIFEST_PDF_SECRET`, `BUS_TICKET_QR_BASE`, `BUS_MANIFESTS_ENABLED`, `BUS_MANIFESTS_AGENCY_IDS` | QR signing returns null; bus manifests stay off by default. |
| Legacy DB | `DATABASE_URL`, `SUPABASE_DB_URL` | Migration/preflight and the raw Postgres pool are unavailable. The staging project now has a working session-pooler URL, so these are optional for boot but required before running migrations. |
| Locale | `NOTIFY_DEFAULT_LOCALE` | Notification locale defaults to `en`. |

Aliases that do not need values when the canonical key is set:
`FB_PROJECT_ID`, `FB_CLIENT_EMAIL`, `FB_PRIVATE_KEY`,
`NEXT_PUBLIC_FIREBASE_DATABASE_ID` (not wired),
`EXPO_PUBLIC_FIREBASE_DATABASE_ID` (mobile only), `S3_BUCKET_NAME`.

---

## 5. Must be sandbox / never production

Preview and Development must never point at production data or money. The
following must use a staging resource, test credentials, or simulation:

| Area | Requirement |
| --- | --- |
| Firebase | Separate staging Firebase project (or the local emulators). Never the production service-account key. |
| Supabase | Use `eatalyft-staging` (`mtimlkzgzlbvjqyyasrf`), never the production `eatalyft` project (`vcamnltdaavrqslhcblt`). Service-role key stays server-only. |
| Notch Pay | Sandbox public/private keys and sandbox webhook hash. |
| MeSomb | Sandbox application/access/secret keys; `PAYMENT_SIMULATION=true`. |
| Didit / KYC | Sandbox API key, sandbox workflow IDs, `KYC_ENVIRONMENT=sandbox`. |
| WhatsApp / Meta | Test business number and test app secret; never production WABA credentials. |
| Mailgun | Sandbox domain / test key. |
| Google Maps | Referrer-restricted staging key. |
| reCAPTCHA / Turnstile | Test keys. |
| AWS / S3 | Staging bucket and least-privilege credentials. |
| Redis | Staging database/prefix; never share keys with production. |
| Sentry | Staging project and token; tag the environment. |
| Auth bypass | `DEV_AUTH_BYPASS` must be blank or `false`; `DEV_BYPASS_UID` blank. |
| Emulators | `NEXT_PUBLIC_FIREBASE_EMULATOR`, `FIREBASE_AUTH_EMULATOR_HOST`, `FIRESTORE_EMULATOR_HOST`, and `GCLOUD_PROJECT` are local-only; never set them in Vercel. |

Also never expose `SUPABASE_SERVICE_ROLE_KEY`, `FIREBASE_PRIVATE_KEY`,
`FIREBASE_SERVICE_ACCOUNT_KEY`, `ADMIN_SECRET`, `SESSION_JWT_SECRET`, or
`AUTH_TOKEN_SECRET` with a `NEXT_PUBLIC_` prefix.

---

## 6. Preview-specific landmines (verified)

### 6.1 Session cookie domain breaks on `*.vercel.app`

`src/lib/session-jwt.ts` sets `Domain=.${NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm'}`
whenever `NODE_ENV === 'production'`. Vercel Preview runs in production mode.
A `.eatalyft.cm` cookie is rejected by the browser on
`<project>-<hash>.vercel.app`, so the session never sticks and login loops back
to `/admin/login`.

Reproduced locally:

- `http://127.0.0.1:5001` with `NEXT_PUBLIC_APEX_DOMAIN=localhost` → login failed
  (cookie `Domain=.localhost` did not match `127.0.0.1`).
- `http://localhost:5001` with the same value → login worked.

Approved direction (design only; not implemented):

1. Add a server-only `COOKIE_DOMAIN`. Production sets `.eatalyft.cm`; Preview
   and Development leave it unset, producing a host-only cookie.
2. Remove `NEXT_PUBLIC_APEX_DOMAIN` from `buildCookieAttributes`; keep it for
   URL/subdomain redirects only.
3. Do **not** use a staging subdomain of `eatalyft.cm` for previews.
4. Apply the same resolved domain to every set/clear path, including logout,
   stale-session clears, signup completion, account deletion, and
   "log out everywhere" (`docs/COOKIE-DOMAIN-DESIGN.md`).

Until that code lands and is approved, Preview login on `*.vercel.app` remains
broken.

### 6.2 Sentry build credentials are build-time, not runtime

The guard reads `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` during
`next build`. Setting them only in the runtime environment is too late. They
must be present in the Vercel **build** environment for the Preview scope.

### 6.3 `NEXT_PUBLIC_*` is baked at build time

Changing `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_APEX_DOMAIN`, the Firebase client
config, the Supabase URL, or the Supabase anon key requires a new deployment.
Preview and Production scopes must be correct before the build starts.

### 6.4 Supabase target check

A placeholder or mismatched Supabase URL logs
`[supabase] TARGET MISMATCH (url-host-not-supabase,key-no-ref-claim)` at boot
and makes admin data routes fail (observed: `users/search` → 500).

The staging project now exists (§1), so pointing Preview at it fixes the target
mismatch. It does not fix the empty schema: with zero public tables, data
routes return `PGRST205` until a forward-only migration set is applied. Do not
run `supabase db push` against the current migration directory (§1.3).

### 6.5 `NEXT_PUBLIC_APP_URL` must not point at production

Session redirects, OTP links, and email links use it. A production value in
Preview sends users and tokens to the wrong environment.

---

## 7. Rotation runbook

Current directive: the keys are already set in the Vercel configuration and are
**not** being rotated now. This section is for a future rotation.

### Prerequisite: split the secrets first

Do not rotate `SESSION_JWT_SECRET` or `ADMIN_SECRET` while Preview and
Production share the same value. Rotating a shared secret logs out every
environment at once and, for `ADMIN_SECRET`, breaks cron/admin scripts and
invalidates outstanding OTPs (the OTP storage hash uses `ADMIN_SECRET` as its
pepper). Split them into per-environment values before rotating either.

### Order

1. **Gateway keys and webhook hashes** — Notch Pay, MeSomb, Didit,
   WhatsApp/Meta. Create the new key at the provider, add it to the affected
   environment, deploy, send a provider test event, verify the signature and
   the credit path, then revoke the old key after an overlap window.
2. **Firebase Admin SDK key** — create a new service-account key in the
   staging/production project, update `FIREBASE_SERVICE_ACCOUNT_KEY` (or the
   three fields), deploy, verify `/api/auth/session` mints a cookie and admin
   guards still resolve, then delete the old key.
3. **`SESSION_JWT_SECRET` and `ADMIN_SECRET`** — only after the split in the
   prerequisite. Deploy both together, then verify login, admin guards, cron,
   FX, and OTP.

### Impact

| Secret | Impact of rotation |
| --- | --- |
| `SESSION_JWT_SECRET` | Every session is invalid; all users are forced to log in again. |
| `AUTH_TOKEN_SECRET` | v2 access/refresh tokens are invalid; mobile/API clients must re-authenticate. |
| `ADMIN_SECRET` | Cron/admin header auth fails until updated; FX quote fallback changes; outstanding OTP hashes/signup tokens no longer verify. |
| `FIREBASE_SERVICE_ACCOUNT_KEY` / private key | No user impact if the new key is deployed before the old key is deleted; otherwise token verification and session minting fail. |
| Gateway keys / webhook hashes | Webhooks with the old signature fail during the overlap; in-flight payouts may fail. Keep both keys active until traffic drains. |
| `TICKET_QR_SECRET` | Previously issued ticket/manifest QR codes stop verifying. |
| `MANIFEST_PDF_SECRET` | Previously generated manifest PDFs/tokens stop verifying (falls back to `TICKET_QR_SECRET`). |

### Rollback

Keep the old credential active until the new deployment is verified. If the new
key fails, restore the previous environment value, redeploy, re-run the provider
test event, and watch for 401/403s, session failures, and payment webhook 4xx
responses.

---

## 8. Open items

- Vercel Preview/Development scopes have not been updated: the CLI is logged
  out. Add the staging Supabase values from §1 to Preview; all pushes remain
  blocked.
- Confirm the Preview scope has the three Sentry build variables (otherwise
  every Preview build exits 1).
- Implement `COOKIE_DOMAIN` per `docs/COOKIE-DOMAIN-DESIGN.md` before expecting
  Preview logins to work. No auth code without approval.
- Build a forward-only migration set and apply it to `eatalyft-staging`; do not
  run `supabase db push` on the current mixed forward/reverse directory.
- Set the staging Auth Site URL and redirect URLs once the Preview hostname is
  known. Do not use a staging subdomain of `eatalyft.cm`.
- Rules deploy remains blocked; `security/firestore-rules-hardening`
  (`b42544e0`) is local only.
