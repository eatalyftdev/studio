# ENV-REGISTRY — EataLyft Push-Ready Environment Registry

**Single source of truth for every environment variable.** Generated from a full
codebase scan (`process.env.*`, `Deno.env.get`, `EXPO_PUBLIC_*`, edge functions,
`server/`, `scripts/`, `mesomb-microservice/`, mobile apps, CI configs).

Conventions used across the registry:

| Marker | Meaning |
|---|---|
| `REQ` | Required — fail fast at boot when absent (`MISSING_ENV: NAME`). |
| `OPT` | Optional — code degrades gracefully with a documented fallback. |
| `SECRET` | Bootstrap secret — typed into the host (Vercel/env-file) manually, **never committed**. |
| `CONFIG` | Non-secret config — may live in `.env.example`, safe to commit. |
| `VAULT` | Third-party API credentials — manageable via the Admin Vault (`/admin/system/third-party`) when the `USE_EXTERNAL_API` flag is on; env remains the fallback. |

> **Vault rule:** env vars are ALWAYS the fallback. Vault (`system_config` + `KYC_MASTER_KEY`)
> overrides env only for modules that explicitly opt in (`whatsapp`, `auth-tokens`,
> `recaptcha-config`, `mapbox-config`, etc. — see `src/lib/third-party/config-catalog.ts`).
> Anything not in the vault catalog (e.g. `SESSION_JWT_SECRET`, DB URLs) is **env-only**.

---

## 1. Core runtime (Next.js app)

| Name | Scope | Req | Kind | Used by | Purpose |
|---|---|---|---|---|---|
| `NODE_ENV` | server | OPT | CONFIG | Next.js / all | `development`/`production`/`test` switch. |
| `PORT` | server | OPT | CONFIG | `server/dev-server.js`, `mesomb-microservice` | HTTP port (default 5000 / 5000). |
| `HOST` | server | OPT | CONFIG | `server/dev-server.js` | Bind host (default 0.0.0.0). |
| `NEXT_PUBLIC_APP_URL` | public | REQ | CONFIG | `src/lib/site.ts`, auth callbacks, webhooks, OTP, wallet links | Canonical app origin. Dev `http://localhost:5000`. **No trailing slash.** |
| `NEXT_PUBLIC_BASE_URL` | public | OPT | CONFIG | legacy pages | Alias of `NEXT_PUBLIC_APP_URL`. |
| `NEXT_PUBLIC_APEX_DOMAIN` | public | OPT | CONFIG | middleware, cookie domain | Apex domain for `__Host-` cookie downgrade logic. |
| `APP_URL` | server | OPT | CONFIG | `server/websocket.js` fallback | Server-side fallback when `NEXT_PUBLIC_APP_URL` unset. |

## 2. Auth / session / admin secrets (env-only, never vault)

| Name | Scope | Req | Kind | Used by | Purpose |
|---|---|---|---|---|---|
| `SESSION_JWT_SECRET` | server | REQ | SECRET | `src/lib/auth/session.ts` (HS256) | Signs `__eatalyft_session` cookie. Min 32 chars. |
| `AUTH_TOKEN_SECRET` | server | REQ | SECRET | v2 auth system, refresh tokens | Signs v2 access/refresh tokens. Min 32 chars. |
| `ADMIN_SECRET` | server | REQ | SECRET | `/api/fx/*`, admin scripts, `scripts/*admin*` | Admin backdoor/header auth. |
| `INTERNAL_SERVICE_KEY` | server | OPT | SECRET | service-to-service `x-service-key` | Shared key for internal API calls. |
| `WEBHOOK_VERIFY_TOKEN` | server | REQ | SECRET | `src/app/api/webhooks/whatsapp/route.ts`, jarvis bridge | Meta webhook verify token (`hub.verify_token`). |
| `ADMIN_UID` / `NEXT_PUBLIC_ADMIN_UID` | mixed | OPT | CONFIG | admin gating | Super-admin Firebase UID bootstrap. |
| `FX_QUOTE_SECRET` | server | REQ | SECRET | `src/lib/fx/quotes.ts` | HMAC-signs FX quotes (anti-tamper). |
| `CRON_SECRET` | server | REQ | SECRET | `/api/fx/refresh`, `vercel.json` cron | Authorizes scheduled refresh (`Authorization: Bearer`). |

## 3. Supabase (Postgres mirror + storage)

| Name | Scope | Req | Kind | Used by | Purpose / obtain from |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | REQ | CONFIG | supabase-js client, `scripts/migrate.ts` | Project URL — Supabase dashboard → Settings → API. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | REQ | CONFIG | browser client | Anon/publishable key (RLS enforced). |
| `SUPABASE_URL` | server | REQ | CONFIG | server clients, edge invoke | Same as public URL, server scope. |
| `SUPABASE_ANON_KEY` | server | REQ | SECRET | server clients, edge functions (`Deno.env`) | Anon key, server scope. |
| `SUPABASE_SERVICE_ROLE_KEY` | server | REQ | SECRET | admin routes, `create-user-by-admin` edge fn | **Service-role key — bypasses RLS. Server only.** |
| `SUPABASE_PROJECT_ID` | server | OPT | CONFIG | CLI / link | Project ref for `supabase link`. |
| `SUPABASE_DB_URL` | server | REQ | SECRET | `supabase db push`, direct PG | `postgresql://postgres:[PASSWORD]@db.[ref].supabase.co:5432/postgres`. |
| `SUPABASE_ACCESS_TOKEN` | local | OPT | SECRET | Supabase CLI auth | Personal access token for CLI. |
| `DATABASE_URL` | server | OPT | SECRET | `server/db.ts` (legacy pool) | Direct PG connection (dormant path). |
| `SUPABASE_WEBHOOK_SECRET` | server | OPT | SECRET | DB webhooks | Signs Supabase Database Webhook payloads. |

## 4. Firebase (Auth + Firestore authoritative + Storage + FCM)

| Name | Scope | Req | Kind | Used by | Purpose / obtain from |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | public | REQ | CONFIG | firebase client (`src/lib/firebase.ts`) | Browser API key (public by design). Firebase console → Project settings. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | public | REQ | CONFIG | firebase client | `*.firebaseapp.com`. |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | public | REQ | CONFIG | firebase client | Project ID. |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | public | REQ | CONFIG | firebase client | `*.firebasestorage.app`. |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | public | REQ | CONFIG | firebase client | Sender ID. |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | public | OPT | CONFIG | analytics | GA measurement ID. |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | public | REQ | CONFIG | firebase client | Web app ID. |
| `NEXT_PUBLIC_FIREBASE_DATABASE_URL` | public | REQ | CONFIG | `firebase-admin.ts` fallback, RTDB | `https://[pid]-default-rtdb.[region].firebasedatabase.app`. |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` / `NEXT_PUBLIC_FCM_VAPID_KEY` | public | REQ* | CONFIG | `useLogin.ts`, `use-fcm.ts` | Web-push VAPID public key. *Two names exist — set both to the same value until unified (Phase 4 fix).* |
| `FIREBASE_DATABASE_ID` | server | OPT | CONFIG | `src/lib/firebase/database-id.ts`, `firebase-admin.ts`, `ai/firebase.ts` | **Firestore** named database ID. Defaults to `eatalyft` in code — only set to override. **Do not confuse with `FIREBASE_DATABASE_URL`** (that is Realtime Database). Project has **no `(default)` database**; omitting this targets a non-existent DB and fails `NOT_FOUND`, which looks like empty data. |
| `NEXT_PUBLIC_FIREBASE_DATABASE_ID` | public | OPT | CONFIG | `src/firebase/index.ts`, `src/lib/firebase/client.ts`, `analytics.ts`, `error-logger.ts` | Browser **Firestore** database ID. Defaults to `eatalyft`. |
| `EXPO_PUBLIC_FIREBASE_DATABASE_ID` | public | OPT | CONFIG | `mobile/shared/firebase.ts`, all Expo apps | Mobile **Firestore** database ID. Defaults to `eatalyft`. |
| `FIREBASE_DATABASE_URL` | server | OPT | CONFIG | `firebase-admin.ts` | Server-side RTDB URL override. |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | server | REQ | SECRET | `firebase-admin.ts`, `bus/book-trip`, `elyft/chat` | **Full service-account JSON (one line). Server only.** Obtain: Firebase console → Project settings → Service accounts → Generate new private key. |
| `FB_PROJECT_ID` / `FIREBASE_PROJECT_ID` | server | OPT | CONFIG | `firebase-admin.ts`, microservice | Project ID for individual-field admin init. |
| `FB_CLIENT_EMAIL` / `FIREBASE_CLIENT_EMAIL` | server | OPT | SECRET | `firebase-admin.ts`, microservice | Service-account client email (alt to JSON key). |
| `FB_PRIVATE_KEY` / `FIREBASE_PRIVATE_KEY` | server | OPT | SECRET | `firebase-admin.ts`, microservice (`\n` → newline) | Service-account private key (alt to JSON key). |
| `GOOGLE_APPLICATION_CREDENTIALS` | server | OPT | CONFIG | jarvis service | Path to `firebase-admin.json` (jarvis container). |

## 5. WhatsApp / OTP (Meta Cloud API + Twilio alt)

| Name | Scope | Req | Kind | Used by | Purpose / obtain from |
|---|---|---|---|---|---|
| `WHATSAPP_SYSTEM_USER_TOKEN` | server | REQ | SECRET+VAULT(`whatsapp`) | `src/lib/otp/channels.ts`, `/api/auth/otp/*`, wa-sender/admin | Permanent Meta System User token — Meta → Business Settings → System Users. |
| `WHATSAPP_PHONE_NUMBER_ID` | server | REQ | CONFIG+VAULT(`whatsapp`) | same as above | Phone Number ID — Meta → WhatsApp → API Setup. |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | server | OPT | CONFIG | OTP mgmt API | WABA ID. |
| `WHATSAPP_APP_SECRET` / `META_APP_SECRET` | server | REQ | SECRET | webhook HMAC (`X-Hub-Signature-256`) | Meta → App → Settings → Basic → App Secret. *Two names accepted — set both equal.* |
| `WHATSAPP_VERIFY_TOKEN` | server | OPT | SECRET | webhook GET verify (alt name) | Alt to `WEBHOOK_VERIFY_TOKEN`. |
| `WHATSAPP_ADMIN_NUMBER` | server | OPT | CONFIG+VAULT | admin resend/notify | E.164 admin number for OTP alerts. |
| `TWILIO_ACCOUNT_SID` | server | OPT | SECRET+VAULT | `src/api/whatsapp/twilio.ts` | Twilio alt channel. |
| `TWILIO_AUTH_TOKEN` | server | OPT | SECRET+VAULT | same | Twilio alt channel. |
| `TWILIO_WHATSAPP_FROM` | server | OPT | CONFIG+VAULT | same | `whatsapp:+...` sender. |

## 6. KYC — Didit (vault-first, env fallback)

| Name | Scope | Req | Kind | Used by | Purpose / obtain from |
|---|---|---|---|---|---|
| `DIDIT_API_KEY` | server | REQ | SECRET+VAULT | `src/lib/kyc/credentials.ts` (`api_key`) | Didit API key — Didit dashboard. |
| `KYC_WORKFLOW_TIER1` / `DIDIT_WORKFLOW_ID` | server | REQ | CONFIG+VAULT | `src/lib/kyc/credentials.ts` (`workflow_tier1`) | Tier-1 verification workflow UUID. |
| `KYC_WORKFLOW_TIER2` | server | REQ | CONFIG+VAULT | `src/lib/kyc/credentials.ts` (`workflow_tier2`) | Tier-2 verification workflow UUID. |
| `DIDIT_WEBHOOK_SECRET` | server | REQ | SECRET+VAULT | `/api/webhooks/didit` (HMAC, V2-canonical) | Didit destination shared key — Didit dashboard → Webhooks. |
| `KYC_ENVIRONMENT` | server | OPT | CONFIG | `src/lib/kyc/service.ts` | `sandbox` \| `production` (default sandbox). |
| `KYC_RETURN_URL` | server | OPT | CONFIG | `src/lib/kyc/service.ts` | Deep-link return; default `${APP_URL}/kyc/return`. |
| `KYC_MASTER_KEY` | server | REQ | SECRET (**env-only**) | vault encrypt/decrypt | 64-hex (or strong passphrase) — encrypts **all** vault credentials at rest. Lose it = re-enter vault. |

## 7. Payments — Notch Pay (primary) + MeSomb (fallback / drain)

Routing: `resolveGatewayForMethod()` prefers **Notch Pay** when
`isNotchConfigured()` is true; otherwise it falls back to **MeSomb** for
MTN/ORANGE. When neither is configured the initiate route returns a structured
`503 INIT_FAILED` (`NoActiveGatewayError`).

### Notch Pay (primary gateway)

| Name | Scope | Req | Kind | Used by | Purpose / obtain from |
|---|---|---|---|---|---|
| `NOTCHPAY_PUBLIC_KEY` | server | REQ | SECRET+VAULT | `src/lib/notchpay-service.ts` (Authorization header) | Notch dashboard → Developers → API keys (sandbox vs live per env). |
| `NOTCHPAY_PRIVATE_KEY` | server | OPT | SECRET+VAULT | `src/lib/notchpay-service.ts` (`X-Grant`, payouts only) | Same page. Transfers also need a **whitelisted egress IP** (Vercel IPs are not stable). |
| `NOTCHPAY_WEBHOOK_HASH` | server | REQ | SECRET | `src/app/api/webhook/notchpay` (`x-notch-signature`) | Notch dashboard → Developers → Webhooks → hash key. Separate sandbox/live. |
| `NOTCHPAY_API_BASE` | server | OPT | CONFIG | `src/lib/notchpay-service.ts` | Default `https://api.notchpay.co`; override for sandbox/proxy. |

### MeSomb (fallback while Notch is unconfigured + drain of in-flight charges)

| Name | Scope | Req | Kind | Used by | Purpose / obtain from |
|---|---|---|---|---|---|
| `MESOMB_APPLICATION_KEY` | server | OPT* | SECRET+VAULT | `mesomb-service.ts` | MeSomb Business Dashboard → Settings → Applications. *REQ only when Notch is off. |
| `MESOMB_ACCESS_KEY` | server | OPT* | SECRET+VAULT | same | Same. |
| `MESOMB_SECRET_KEY` | server | OPT* | SECRET+VAULT | same (HMAC) | Same. |
| `MESOMB_WEBHOOK_SECRET` | server | OPT* | SECRET | `/api/webhook/mesomb` (`X-MeSomb-Webhook-Signature`) | MeSomb Dashboard → Webhooks. |
| `PAYMENT_SIMULATION` | server | OPT | CONFIG | payment dispatch | `true` = instant SUCCESSFUL, no charges. **Never true in prod.** |

> **Phase 1 monolith (retired):** `MESOMB_SERVICE_KEY`, `MESOMB_MICROSERVICE_URL`,
> `EATAPAY_INTERNAL_KEY`, `USE_EXTERNAL_PAYMENT_SERVICE`, `EATALYFT_MAIN_APP_URL`
> (microservice callbacks), `RIDE_API_URL` / `FOOD_API_URL` / `PARCEL_API_URL`
> (Railway proxies) and the `mesomb-microservice/` deploy (§11) were removed.
> Only JARVIS / Elyft AI remains a separate service (§12).

## 8. WebSocket / realtime (`server/`)

| Name | Scope | Req | Kind | Used by | Purpose |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_WS_URL` | public | OPT | CONFIG | `socket.ts`, broadcast, dispatch | WS origin (`http://localhost:3001` dev). |
| `WEBSOCKET_URL` | server | OPT | CONFIG | admin toggle/flush | Server-side WS origin. |
| `WS_INTERNAL_URL` | server | OPT | CONFIG | broadcast fallback | Internal WS URL. |
| `WEBSOCKET_SECRET` | server | REQ | SECRET | `server/websocket.{ts,js}` HMAC | Signs WS handshakes. |
| `WS_PORT` / `WEBSOCKET_PORT` | server | OPT | CONFIG | ws servers | WS listen port (default 3001). |
| `ALLOWED_ORIGINS` | server | OPT | CONFIG | ws CORS | Comma-separated origins. |
| `WAHA_GATEWAY_URL` / `WAHA_GATEWAY_SECRET` / `WAHA_SESSION` / `WAHA_ENGINE` / `WAHA_WEBHOOK_URL` | server | OPT | CONFIG+SECRET | `server/websocket.js` WAHA bridge | Legacy WAHA gateway bridge (dormant unless configured). |

## 9. Email / maps / captcha / AI / storage / misc (web)

| Name | Scope | Req | Kind | Used by | Purpose / obtain from |
|---|---|---|---|---|---|
| `MAILGUN_API_KEY` | server | REQ* | SECRET+VAULT | `src/lib/mail/mailgun.ts` | *Required if email enabled. Mailgun dashboard. |
| `MAILGUN_DOMAIN` | server | REQ* | CONFIG+VAULT | same | Sending domain. |
| `MAILGUN_FROM_EMAIL` | server | OPT | CONFIG | same | Default sender. |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | public | OPT | CONFIG | UI | Support address. |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | public | REQ* | CONFIG+VAULT(`mapbox-config` analog) | maps components | *Required for maps. Google Cloud Console → Maps JS API (restrict by HTTP referrer). |
| `NEXT_PUBLIC_GOOGLE_MAP_ID` | public | OPT | CONFIG | maps styling | Map style ID. |
| `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` | public | OPT | CONFIG+VAULT(`recaptcha-config`) | captcha client | reCAPTCHA v2/v3 site key. |
| `RECAPTCHA_SECRET_KEY` | server | OPT | SECRET+VAULT | captcha verify | reCAPTCHA secret. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | public | OPT | CONFIG | `src/components/otp/PhoneStep.tsx` | Cloudflare Turnstile site key. |
| `TURNSTILE_SECRET_KEY` | server | OPT | SECRET+CONFIG | `src/lib/otp/flow.ts`, `src/lib/otp/integrity.ts` | Cloudflare Turnstile secret. Enforced only when set (bot gate). |
| `GOOGLE_GENAI_API_KEY` | server | OPT | SECRET+VAULT | AI features | Google AI Studio. |
| `AWS_REGION` / `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_S3_BUCKET` | server | OPT | SECRET+CONFIG | S3 storage lib | KYC docs / uploads bucket. **Note:** `health-checker.ts` reads `S3_BUCKET_NAME` — set that alias too (Phase 4 unification). |
| `REDIS_URL` / `REDIS_PASSWORD` / `REDIS_TLS` / `REDIS_KEY_PREFIX` / `REDIS_DB` | server | OPT | SECRET+CONFIG | realtime/cache/session | `redis://localhost:6379` dev. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | server | OPT | SECRET | `src/lib/otp/edge.ts` edge block checks | Upstash REST API. Unset = edge check alone skips open. |
| `JARVIS_URL` / `NEXT_PUBLIC_JARVIS_URL` | mixed | OPT | CONFIG | jarvis client | `http://localhost:4000` dev. |
| `JARVIS_SERVICE_KEY` | server | OPT | SECRET | jarvis auth | Shared key with jarvis service. |
| `NEXT_PUBLIC_RIDE_API` / `NEXT_PUBLIC_FOOD_API` / `NEXT_PUBLIC_PARCEL_API` | public | OPT | CONFIG | service links | Legacy deep-link bases (in-app execution; no microservice). |
| `NEXT_PUBLIC_ENABLE_V2_CHECKOUT` / `NEXT_PUBLIC_ENABLE_AI_RECOMMENDATIONS` / `NEXT_PUBLIC_ENABLE_DARK_MODE` | public | OPT | CONFIG | feature flags | UI gates. |
| `GOOGLE_SITE_VERIFICATION` | public | OPT | CONFIG | SEO | Search Console token. |
| `NEXT_PUBLIC_SENTRY_DSN` | public | OPT | CONFIG | `instrumentation-client`, sentry configs | Sentry DSN (public). |
| `SENTRY_AUTH_TOKEN` / `SENTRY_ORG` / `SENTRY_PROJECT` | local | OPT | SECRET+CONFIG | sourcemap upload | Sentry release upload. |

## 10. Supabase Edge Function (`supabase/functions/create-user-by-admin`)

Provided via `supabase secrets set` (NOT `.env.local`):

| Name | Req | Purpose |
|---|---|---|
| `SUPABASE_URL` | REQ | Project URL (auto-provided in Supabase-hosted functions). |
| `SUPABASE_SERVICE_ROLE_KEY` | REQ | Service-role key (set via `supabase secrets set`). |
| `SUPABASE_ANON_KEY` | REQ | Anon key (set via `supabase secrets set`). |

## 11. MeSomb microservice — RETIRED (Phase 1 monolith)

The `mesomb-microservice/` Express deploy was folded into the Next.js app
(native in-system execution via `src/lib/mesomb-service.ts`). No separate
process, no `PORT`, no `x-service-key`, no callback URL. The table below is
kept for historical reference only — do not set these vars.

| Name | Status |
|---|---|
| `PORT`, `MESOMB_SERVICE_KEY`, `EATALYFT_MAIN_APP_URL` | Retired with the microservice. |
| `MESOMB_APPLICATION_KEY` / `MESOMB_ACCESS_KEY` / `MESOMB_SECRET_KEY` | Still live — now consumed directly by the main app (§7). |
| `MESOMB_WEBHOOK_SECRET` | Still live — `/api/webhook/mesomb` (§7). |

## 12. Jarvis service (`eatalyft-jarvis/`, separate deploy)

See `eatalyft-jarvis/.env.example`: `WHATSAPP_TOKEN`, `PHONE_NUMBER_ID`, `WABA_ID`,
`WEBHOOK_VERIFY_TOKEN` (must equal §2 token), `JARVIS_ENGINE`, `JARVIS_MODEL`,
`OLLAMA_BASE_URL`, `ANTHROPIC_API_KEY`, `JARVIS_SERVICE_KEY` (must equal §9 key),
`EATALYFT_API_URL`, `RIDE_API_URL`, `FOOD_API_URL`, `PARCEL_API_URL`, `ADMIN_PHONE`,
`REDIS_URL`, `SESSION_TTL`, `WHISPER_MODEL`, `ENABLE_VOICE_REPLY`,
`FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS`, `PORT`, `ENVIRONMENT`, `LOG_LEVEL`.

## 13. Mobile apps (`mobile/*`, `apps/eatalyft-realtor`)

`EXPO_PUBLIC_*` are **baked in at build time** — a staging/prod change requires a rebuild
(EAS Update for JS-only, full rebuild for native/config changes).

| Name | Req | Purpose |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | REQ | Backend origin (`https://eatalyft.cm` prod). |
| `EXPO_PUBLIC_WS_URL` | OPT | WS origin. |
| `EXPO_PUBLIC_FIREBASE_API_KEY` / `_AUTH_DOMAIN` / `_PROJECT_ID` / `_STORAGE_BUCKET` / `_MESSAGING_SENDER_ID` / `_APP_ID` / `_DATABASE_URL` | REQ | Same Firebase project as web (§4). |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` | REQ* | Maps (same key as web, restricted by app ID). |
| `EXPO_PUBLIC_SENTRY_DSN` | OPT | Native crash reporting. |
| `EAS_PROJECT_ID` (eas.json) | REQ | Per-app EAS project for builds/updates. |

## 15. Notifications push (Phase: notifications)

| Name | Scope | Req | Kind | Used by | Purpose / obtain from |
|---|---|---|---|---|---|
| `VAPID_PUBLIC_KEY` | public | REQ* | CONFIG+VAULT | `push-web.ts`, SW subscribe | Web Push app-server key (`npx web-push generate-vapid-keys`). *Required for PWA push. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | public | REQ* | CONFIG | `push-web.ts` | Browser alias of the same key (same value). |
| `VAPID_PRIVATE_KEY` | server | REQ* | SECRET | `src/lib/notify/webpush.ts` | VAPID private key — signs push JWTs. Server only. |
| `VAPID_SUBJECT` | server | OPT | CONFIG | `src/lib/notify/webpush.ts` | `mailto:` contact for push services (default `mailto:support@eatalyft.cm`). |
| `EXPO_ACCESS_TOKEN` | server | REQ* | SECRET | `src/lib/notify/expo-push.ts` | Expo Push Service token — expo.dev → Account → Access Tokens. *Required for native push. |
| `NOTIFY_DEFAULT_LOCALE` | server | OPT | CONFIG | notify service | `en` \| `fr` fallback when profile locale unknown. |
| `FCM_V1_SERVICE_ACCOUNT` | server | OPT | SECRET | `src/lib/notify/fcm.ts` (planned, NOTIFICATIONS.md §8) | FCM v1 service-account JSON **on one line**. Server only. Firebase console → Project settings → Service accounts. |
| `APNS_KEY_ID` | server | OPT | CONFIG | direct-APNs fallback (planned) | Apple Developer → Keys → APNs key ID. Expo-managed by default. |
| `APNS_TEAM_ID` | server | OPT | CONFIG | direct-APNs fallback (planned) | Apple Developer → Membership → Team ID. |
| `APNS_PRIVATE_KEY` | server | OPT | SECRET | direct-APNs fallback (planned) | APNs `.p8` private key contents. Server only. |

FCM-direct reuses the existing Firebase Admin credential (§4) — no extra key.

## 14. CI / deploy hosts (Vercel, EAS, Supabase, Fly)

| Host | Keys to set |
|---|---|
| Vercel (web prod/preview) | §§1–9 REQ rows + `CRON_SECRET`; `PAYMENT_SIMULATION=false`; preview may use sandbox `KYC_ENVIRONMENT`. |
| EAS (mobile) | §13; `EXPO_PUBLIC_API_URL` per channel (dev/staging/prod). |
| Supabase (edge fns + `db push`) | §10 secrets; `SUPABASE_DB_URL` + `SUPABASE_ACCESS_TOKEN` locally for CLI. |
| Fly/Railway (ws, jarvis, microservice) | §8 / §12 / §11 respectively. |

---

## Change protocol

1. New env var? Add it here first (name, scope, req/opt, kind, used-by, purpose, obtain-from).
2. Add placeholder to `.env.example` (config) — never real values.
3. Add to typed schema (`src/lib/env.ts`, Phase 3) with fail-fast `MISSING_ENV` behavior.
4. If third-party credential with admin UI need → add to vault catalog, keep env fallback.
5. Update `/api/health/env` expected-key list (Phase 3).
