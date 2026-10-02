# Vercel Environment Variable Checklist

> Go through this list top-to-bottom in the Vercel dashboard. Env status is
> names + booleans only — paste real values yourself. Never commit secrets.
> Generate secrets with the exact command `openssl rand -hex 32`.

## Money / Auth (server-only — Production + Preview)

- [ ] **SESSION_JWT_SECRET** — generate: `openssl rand -hex 32` (min 32 chars) — `src/lib/auth/session.ts`
- [ ] **AUTH_TOKEN_SECRET** — generate: `openssl rand -hex 32` (min 32 chars) — v2 auth token signing
- [ ] **ADMIN_SECRET** — generate: `openssl rand -hex 32` (min 16 chars) — admin header auth + OTP pepper
- [ ] **CRON_SECRET** — generate: `openssl rand -hex 32` (min 16 chars) — Vercel cron Bearer token for `/api/fx/refresh`
- [ ] **INTERNAL_SERVICE_KEY** — generate: `openssl rand -hex 32` — service-to-service `x-service-key`
- [ ] **WEBHOOK_VERIFY_TOKEN** — generate: `openssl rand -hex 32` — Meta webhook `hub.verify_token`
- [ ] **FX_QUOTE_SECRET** — generate: `openssl rand -hex 32` — HMAC-signs FX quotes (anti-tamper)
- [ ] **MESOMB_SERVICE_KEY** — generate: `openssl rand -hex 32` — main app → EataPay microservice
- [ ] **EATAPAY_INTERNAL_KEY** — generate: `openssl rand -hex 32` — EataPay internal auth
- [ ] **JARVIS_SERVICE_KEY** — generate: `openssl rand -hex 32` — jarvis auth
- [ ] **WEBSOCKET_SECRET** — generate: `openssl rand -hex 32` — WS handshake HMAC
~~- [ ] **MESOMB_SERVICE_KEY** — generate: `openssl rand -hex 32` — main app → EataPay microservice~~ (retired with the `mesomb-microservice/` deploy — do not generate)
~~- [ ] **EATAPAY_INTERNAL_KEY** — generate: `openssl rand -hex 32` — EataPay internal auth~~ (retired — do not generate)
- [ ] **SUPABASE_SERVICE_ROLE_KEY** — get from: Supabase dashboard → Settings → API — bypasses RLS, server only
- [ ] **KYC_MASTER_KEY** — generate: `openssl rand -hex 32` — AES-256-GCM vault master key (env-only; losing it = re-enter vault)

**Third-party secrets (server-only)**

- [ ] **FIREBASE_SERVICE_ACCOUNT_KEY** — get from: Firebase console → Project settings → Service accounts → Generate new private key (copy JSON to one line) — OR set the three fields below:
- [ ] **FIREBASE_PROJECT_ID** — get from: Firebase console → Project settings
- [ ] **FIREBASE_CLIENT_EMAIL** — get from: Firebase service account
- [ ] **FIREBASE_PRIVATE_KEY** — get from: Firebase service account (replace `\n` with real newlines)

- [ ] **SUPABASE_URL** — get from: Supabase dashboard → Settings → API
- [ ] **SUPABASE_DB_URL** — get from: Supabase dashboard → Settings → Database → Connection string (direct connection)

- [ ] **DIDIT_API_KEY** — get from: didit.me → Dashboard → API Keys
- [ ] **KYC_WORKFLOW_TIER1** — get from: Didit console → Workflows (Tier-1 UUID)
- [ ] **KYC_WORKFLOW_TIER2** — get from: Didit console → Workflows (Tier-2 UUID)
- [ ] **DIDIT_WEBHOOK_SECRET** — get from: Didit dashboard → Webhooks → destination shared key

- [ ] **WHATSAPP_SYSTEM_USER_TOKEN** — get from: Meta → Business Settings → System Users → Tokens
- [ ] **WHATSAPP_PHONE_NUMBER_ID** — get from: Meta → WhatsApp → API Setup
- [ ] **WHATSAPP_APP_SECRET** — get from: Meta → App → Settings → Basic → App Secret (alias: `META_APP_SECRET`)
- [ ] **WEBHOOK_VERIFY_TOKEN** — get from: Meta → App → Webhooks → Verify Token

- [ ] **MESOMB_APPLICATION_KEY** — get from: business.mesomb.com → Settings → Applications
- [ ] **MESOMB_ACCESS_KEY** — get from: MeSomb dashboard
- [ ] **MESOMB_SECRET_KEY** — get from: MeSomb dashboard
- [ ] **MESOMB_WEBHOOK_SECRET** — get from: MeSomb Dashboard → Webhooks → Signing Secret
- [ ] **MESOMB_MICROSERVICE_URL** — ~~value: `https://eatapay.eatalyft.cm` — do NOT use `mesomb.eatalyft.cm` (no DNS)~~ retired with the `mesomb-microservice/` deploy — do not set

- [ ] **MAILGUN_API_KEY** — get from: mailgun.com → Account settings
- [ ] **MAILGUN_DOMAIN** — get from: mailgun.com → Sending → Domains

- [ ] **AWS_ACCESS_KEY_ID** — get from: AWS IAM Console
- [ ] **AWS_SECRET_ACCESS_KEY** — get from: AWS IAM Console (paired with above)

- [ ] **GOOGLE_MAPS_API_KEY** — get from: Google Cloud Console → APIs & Services (restrict by HTTP referrer)
- [ ] **RECAPTCHA_SECRET_KEY** — get from: Google reCAPTCHA → Admin console
- [ ] **GOOGLE_GENAI_API_KEY** — get from: Google AI Studio → API keys

- [ ] **VAPID_PRIVATE_KEY** — generate: `npx web-push generate-vapid-keys` → the private key
- [ ] **VAPID_SUBJECT** — value: `mailto:support@eatalyft.cm`

- [ ] **EXPO_ACCESS_TOKEN** — get from: expo.dev → Account → Access Tokens
- [ ] **FCM_V1_SERVICE_ACCOUNT** — get from: Firebase console → Project settings → Service accounts (one-line JSON; direct-FCMv1 fallback)
- [ ] **APNS_KEY_ID** — get from: Apple Developer → Keys (direct-APNs fallback; Expo-managed by default)
- [ ] **APNS_TEAM_ID** — get from: Apple Developer → Membership
- [ ] **APNS_PRIVATE_KEY** — get from: Apple Developer → Keys → `.p8` contents (direct-APNs fallback)

- [ ] **REDIS_URL** — get from: Upstash Dashboard (or self-hosted Redis URL)
- [ ] **REDIS_PASSWORD** — get from: Upstash Dashboard (if auth enabled)
- [ ] **UPSTASH_REDIS_REST_URL** — get from: Upstash Dashboard → REST API (edge block checks)
- [ ] **UPSTASH_REDIS_REST_TOKEN** — get from: Upstash Dashboard → REST API (edge block checks)

- [ ] **TURNSTILE_SECRET_KEY** — get from: Cloudflare dashboard → Turnstile

- [ ] **SENTRY_DSN** — get from: Sentry project → Client Keys → DSN (server-only DSN; separate from public)
- [ ] **SUPABASE_DB_URL** — get from: Supabase dashboard → Settings → Database → Connection string

## Public (safe in client — all environments)

- [ ] **NEXT_PUBLIC_APP_URL** — value: `https://eatalyft.cm` (production) / `http://localhost:5000` (dev)
- [ ] **NEXT_PUBLIC_SUPABASE_URL** — value: your Supabase project URL
- [ ] **NEXT_PUBLIC_SUPABASE_ANON_KEY** — value: from Supabase dashboard → Settings → API (anon key, RLS enforced)
- [ ] **NEXT_PUBLIC_FIREBASE_API_KEY** — get from: Firebase console → Project settings → Web apps
- [ ] **NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN** — e.g. `your-project.firebaseapp.com`
- [ ] **NEXT_PUBLIC_FIREBASE_PROJECT_ID** — Firebase project ID
- [ ] **NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET** — e.g. `your-project.firebasestorage.app`
- [ ] **NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID** — numeric sender ID
- [ ] **NEXT_PUBLIC_FIREBASE_APP_ID** — e.g. `1:123456789:web:abc123`
- [ ] **NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID** — e.g. `G-XXXXXXXXXX` (optional; GA analytics)
- [ ] **NEXT_PUBLIC_FIREBASE_DATABASE_URL** — e.g. `https://your-project-default-rtdb.region.firebasedatabase.app`
- [ ] **NEXT_PUBLIC_FIREBASE_VAPID_KEY** — set BOTH VAPID names to the same value: `npx web-push generate-vapid-keys` (public key)
- [ ] **NEXT_PUBLIC_FCM_VAPID_KEY** — same value as above (alias until unified)
- [ ] **NEXT_PUBLIC_ENABLE_V2_CHECKOUT** — value: `true` (or `false` to disable)
- [ ] **NEXT_PUBLIC_ENABLE_AI_RECOMMENDATIONS** — value: `true`
- [ ] **NEXT_PUBLIC_ENABLE_DARK_MODE** — value: `true`
- [ ] **NEXT_PUBLIC_SUPPORT_EMAIL** — value: `support@eatalyft.cm`
- [ ] **NEXT_PUBLIC_SITE_URL** — value: `https://eatalyft.cm` (legacy alias)
- [ ] **NEXT_PUBLIC_BASE_URL** — value: `https://eatalyft.cm` (legacy alias of NEXT_PUBLIC_APP_URL)
- [ ] **NEXT_PUBLIC_APEX_DOMAIN** — value: `eatalyft.cm` (for `__Host-` cookie domain)
- [ ] **NEXT_PUBLIC_GOOGLE_MAPS_API_KEY** — same as server-side `GOOGLE_MAPS_API_KEY`
- [ ] **NEXT_PUBLIC_GOOGLE_MAP_ID** — from: Google Cloud Console → Maps → Map Styles
- [ ] **NEXT_PUBLIC_RECAPTCHA_SITE_KEY** — from: Google reCAPTCHA → Admin console
- [ ] **GOOGLE_SITE_VERIFICATION** — from: Google Search Console
- [ ] **NEXT_PUBLIC_SENTRY_DSN** — from: Sentry → Client Keys → DSN
- [ ] **NEXT_PUBLIC_WS_URL** — value: production WebSocket origin (falls back to origin detection when unset)
- [ ] **NEXT_PUBLIC_VAPID_PUBLIC_KEY** — same value as `VAPID_PUBLIC_KEY`
- [ ] **NEXT_PUBLIC_TURNSTILE_SITE_KEY** — get from: Cloudflare dashboard → Turnstile
- [ ] **NEXT_PUBLIC_RIDE_API** — ~~value: ride microservice URL (or `https://eatalyft.cm` if self-hosted)~~ retired — monolith needs no service URLs; do not set
- [ ] **NEXT_PUBLIC_FOOD_API** — ~~value: food microservice URL~~ retired — do not set
- [ ] **NEXT_PUBLIC_PARCEL_API** — ~~value: parcel microservice URL~~ retired — do not set
- [ ] **NEXT_PUBLIC_JARVIS_URL** — value: jarvis service URL

**Service URLs (all environments)**

- [ ] **MESOMB_MICROSERVICE_URL** — ~~value: `https://eatapay.eatalyft.cm`~~ retired with the `mesomb-microservice/` deploy — do not set
- [ ] **EATALYFT_MAIN_APP_URL** — ~~value: `https://eatalyft.cm` (microservice callbacks)~~ retired — do not set
- [ ] **PAYMENT_SIMULATION** — value: `false` (MUST be `false` in production)
- [ ] **JARVIS_URL** — value: same as `NEXT_PUBLIC_JARVIS_URL` (server-side)
- [ ] **JARVIS_SERVICE_KEY** — value: shared with jarvis service
- [ ] **KYC_ENVIRONMENT** — value: `production` (or `sandbox` for preview/staging)
- [ ] **KYC_RETURN_URL** — value: `https://eatalyft.cm/kyc/return` (or leave blank to use default)
- [ ] **OTP_INTEGRITY_PACKAGES** — value: `cm.eatalyft.customer,cm.eatalyft.realtor` (Android package allowlist, comma-separated)
- [ ] **INTERNAL_API_URL** — optional server override for `src/lib/internal-fetch.ts` (falls back to `NEXT_PUBLIC_APP_URL`)

**After setting all variables (Vercel)**

1. `vercel --prod` (or merge to main branch to trigger auto-deploy)
2. After deploy: `curl https://eatalyft.cm/api/health` → expect `200` + `status: ok`
3. `curl https://eatalyft.cm/api/health/env` → boot keys all `configured: true`
4. Test login flow end-to-end (desktop + mobile)
5. Test protected page navigation end-to-end (desktop + mobile)

## Mobile (EAS secrets, not Vercel)

> These are configured in `eas.json` / EAS Build dashboard, **not** Vercel.
> `EXPO_PUBLIC_*` vars are baked at build time — staging/prod changes need a rebuild.

- [ ] **EXPO_PUBLIC_API_URL** — value: `https://eatalyft.cm` (prod) — set per EAS build profile
- [ ] **EXPO_PUBLIC_WS_URL** — value: `wss://eatalyft.cm` (prod)
- [ ] **EXPO_PUBLIC_FIREBASE_API_KEY** — from: Firebase console → Project settings
- [ ] **EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN** — Firebase auth domain
- [ ] **EXPO_PUBLIC_FIREBASE_PROJECT_ID** — Firebase project ID
- [ ] **EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET** — Firebase storage bucket
- [ ] **EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID** — Firebase sender ID
- [ ] **EXPO_PUBLIC_FIREBASE_APP_ID** — Firebase web app ID
- [ ] **EXPO_PUBLIC_FIREBASE_DATABASE_URL** — Firebase RTDB URL
- [ ] **EXPO_PUBLIC_GOOGLE_MAPS_API_KEY** — Google Maps (restrict by app ID)
- [ ] **EXPO_PUBLIC_SENTRY_DSN** — Sentry DSN for native crash reporting
- [ ] **EAS_PROJECT_ID** — replace `YOUR_EAS_PROJECT_ID` in each `mobile/*/app.json`

> **Native config files (NOT env vars):** download `google-services.json` + `GoogleService-Info.plist` per app from Firebase console → place in `mobile/<app>/`. These are gitignored — add via EAS credentials, not the dashboard.

**Supabase Edge Functions (supabase secrets set — NOT Vercel)**

> Set via `supabase secrets set` in Supabase dashboard, **not** Vercel.

- [ ] **SUPABASE_URL** — auto-provided in Supabase-hosted functions
- [ ] **SUPABASE_SERVICE_ROLE_KEY** — get from: Supabase dashboard → Settings → API
- [ ] **SUPABASE_ANON_KEY** — get from: Supabase dashboard → Settings → API

**MeSomb microservice (RETIRED — do not deploy or set any of the below)**

> The standalone Express app was deleted (`ARCHITECTURE.md` §20). Native in-system execution in the main app only. Section kept so nobody re-provisions this.

- [ ] ~~**PORT** — value: `5000`~~ retired
- [ ] ~~**MESOMB_SERVICE_KEY** — must equal main-app `MESOMB_SERVICE_KEY`~~ retired
- [ ] ~~**MESOMB_APPLICATION_KEY** — get from: MeSomb dashboard~~ → still live, set on the **main app** instead
- [ ] ~~**MESOMB_ACCESS_KEY** — get from: MeSomb dashboard~~ → still live, set on the **main app** instead
- [ ] ~~**MESOMB_SECRET_KEY** — get from: MeSomb dashboard~~ → still live, set on the **main app** instead
- [ ] ~~**MESOMB_WEBHOOK_SECRET** — get from: MeSomb dashboard → Webhooks~~ → still live, set on the **main app** instead
- [ ] ~~**EATALYFT_MAIN_APP_URL** — value: `https://eatalyft.cm`~~ retired
- [ ] ~~**FIREBASE_PROJECT_ID** — Firebase service account~~ retired from this deploy (kept on main app)
- [ ] ~~**FIREBASE_CLIENT_EMAIL** — Firebase service account email~~ retired from this deploy (kept on main app)
- [ ] ~~**FIREBASE_PRIVATE_KEY** — Firebase service account private key~~ retired from this deploy (kept on main app)