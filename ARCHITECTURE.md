# EataLyft Technologies — Architecture Reference

> **Stack**: Next.js 15 (App Router) · Firebase Auth + Firestore · Supabase (payments sync only) · Socket.IO real-time engine · Notch Pay (primary, in-system fetch) + MeSomb (fallback) · Expo/React Native

> ## !! READ FIRST — what is actually live
>
> This document mixes **verified-live** behaviour with **designed-but-unbuilt**
> schema. Read the labels literally.
>
> **Live today**
> - Firebase Auth + Firestore are the system of record for users, wallets,
>   transactions, rides, orders, parcels and every money balance.
> - Notch Pay + MeSomb execute payments in-process (no external service).
> - Firestore database is the **named** instance `eatalyft`
>   (`projects/eatalyft237/databases/eatalyft`, ENTERPRISE, europe-west4).
>   There is **no `(default)` database** on this project — see §30.
>
> **NOT live**
> - **No Postgres migration has been applied.** `20261002`–`20261009` exist as
>   files only. Every table, RLS policy, trigger and function they define is
>   scaffolding. `wallet_transfer()` does not exist in the live database.
> - **`service_role` cannot read most Postgres tables** — `profiles`, `rides`,
>   `food_orders`, `parcels`, `listings`, `kyc_profiles`, `app_settings`,
>   `role_permissions` and all `*_profiles` return HTTP 403. Only `wallets`
>   reads clean. See §31.
> - **The Postgres ledger is not the money path.** 34 files write Firestore
>   balances; none call the ledger. Plan: `docs/LEDGER-CUTOVER-PLAN.md`.
> - **Firestore security rules have never been deployed.** The Firebaserules
>   API reports zero rulesets and zero releases for this project. See §30.
> - `next build` completes ONLY with an explicit heap cap. `vercel.json` sets
>   `NODE_OPTIONS=--max-old-space-size=4096`; the local `build` script now does
>   too. At Node's default (~2.1 GB) it dies with "JavaScript heap out of
>   memory" during compile. `npm run lint` is not a real gate (no in-tree ESLint
>   config); `tsc --noEmit` is the real typed gate
>   (`.github/workflows/check.yml`). Verified 2026-10-13: `tsc --noEmit`
>   clean, unit tests 293/293 (`tests/redis-resilience.test.ts` covers
>   ENOTFOUND/ETIMEDOUT degraded mode + IP-block enforcement without Redis),
>   `npm run check:links` 829/829. `next build` needs the heap cap and was
>   last verified 2026-10-07 (exit 0); `.next` cache cleared 2026-10-13
>   after removing duplicated top-level service pages.
>
> Agent skills map: SKILLS.md (which skill to activate per task, pinned versions, safety review).

---

---

## Fonts (self-hosted — no build-time or runtime network)

`next/font/google` is no longer used anywhere, so builds no longer reach
`fonts.googleapis.com` / `fonts.gstatic.com`.

- **Poppins** (root layout, weights 300–800, latin) — `next/font/local` from
  `src/app/fonts/poppins/Poppins-*.woff2`, variable `--font-poppins`.
- **Geist Sans/Mono** (`bento`, `marketing`, `settle` layouts) — the bundled
  `geist` package (`geist/font/sans`, `geist/font/mono`), variables
  `--font-geist-sans` / `--font-geist-mono` (unchanged names).
- Space Grotesk (offline screen only) — local `@font-face` over
  `public/fonts/SpaceGrotesk-Variable.woff2`.

Removed the render-blocking Google Material Symbols stylesheet and its two
`preconnect`s from the root layout; its only consumer
(`src/components/icons-material.tsx`) was unimported dead code and was deleted,
dropping a ~4 MB icon font from every page.

## Running the Python service (JARVIS)

JARVIS is the only Python in the monolith. It is a WhatsApp AI assistant
(FastAPI + uvicorn) and the sole exception to the "JARVIS stays separate" rule.

### Working directory

**All commands must run from `eatalyft-jarvis/`.** The skill modules under
`skills/` load by relative path, so running pytest from the repo root fails
every skill test.

### Local setup

```bash
# Windows (PowerShell)
cd eatalyft-jarvis
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
pip install -r requirements-voice.txt   # optional Kokoro TTS

# bash equivalent
cd eatalyft-jarvis
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
```

CI installs only the core deps (`fastapi`, `httpx`, `redis`, `pytest`,
`pytest-asyncio`). Whisper/Kokoro/FAISS are optional at runtime — `voice.py`
and `memory.py` log a warning and degrade instead of failing.

### Run

```bash
# Windows
.venv\Scripts\python.exe -m uvicorn bridge.main:app --host 127.0.0.1 --port 8000

# bash
python -m uvicorn bridge.main:app --host 127.0.0.1 --port 8000
```

Smoke test:

```bash
curl http://127.0.0.1:8000/health
# {"status":"ok|degraded","version":"2.0.0","services":{...}}
```

`degraded` means a dependency is down — most commonly `redis`, which is not
running locally. It is not an error state.

Note `npm run dev` boots a **production** Next server (`next start`) and needs
a completed build; it is unrelated to this service.

### Tests

```bash
cd eatalyft-jarvis
.venv\Scripts\python.exe -m pytest -q     # 23 passed
```

### Environment variables

`bridge/config.py` loads `.env` from the **service root** (not cwd) and refuses
to start if a required variable is missing, printing each one with its purpose.

Required: `WHATSAPP_TOKEN`, `PHONE_NUMBER_ID`, `META_APP_SECRET`,
`WEBHOOK_VERIFY_TOKEN`, `JARVIS_SERVICE_KEY`, `EATALYFT_API_URL`, `REDIS_URL`.

Optional: `ADMIN_PHONE`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `JARVIS_ENGINE`,
`JARVIS_MODEL`, `OLLAMA_BASE_URL`, `EMBEDDING_MODEL`, `MEMORY_DIR`,
`MEMORY_TOP_K`, `SESSION_TTL`, `WHISPER_MODEL`, `ENABLE_VOICE_REPLY`,
`GOOGLE_APPLICATION_CREDENTIALS`.

`JARVIS_SERVICE_KEY` must match `JARVIS_SERVICE_KEY` / `EATALYFT_API_KEY` on the
Next.js side — it is the bearer token JARVIS presents to every `/api/v1/*` and
`/api/admin/*` call, verified in `src/lib/jarvis-auth.ts` with a timing-safe
compare that fails closed (503 when unconfigured).

### Deployment status: ⏸️ PAUSED — not deployed (2026-10-03)

JARVIS is merged as **source code only**. It is not deployed, not hosted and not
wired to any environment:

- `jarvis.eatalyft.cm` does not resolve (DNS NXDOMAIN); no Railway/Fly/Render
  deployment target is configured in this repo.
- `.vercelignore` excludes `eatalyft-jarvis/` from the web deployment, and the
  folder holds no `.ts`/`.tsx`, so it cannot affect the Next.js build.
- **The webhook authentication fix is in the tree but is NOT live.** Before it,
  `POST /webhook` accepted anonymous requests (verified: HTTP 200 with the full
  pipeline queued) and `GET /webhook` accepted the hardcoded token
  `eatalyft-jarvis-verify`. Both are fixed and verified locally; the fix only
  reaches users once a host is stood up.
- Hosting rationale and config: `docs/JARVIS-HOSTING.md`.

### Security model

| Endpoint | Auth |
|---|---|
| `GET /health` | Public. Returns service status only — never config values. |
| `GET /webhook` | Meta subscribe handshake against `WEBHOOK_VERIFY_TOKEN`. No hardcoded default. |
| `POST /webhook` | `X-Hub-Signature-256` HMAC-SHA256 over the raw body, verified against `META_APP_SECRET` with a constant-time compare, **before** the body is parsed or any work is scheduled. |

JARVIS is never callable anonymously. Both were exploitable before this
section existed — see CHANGELOG.

### Hosting

**Separate always-on host (Railway), not Vercel serverless.** `torch` alone is
a 528.9 MB wheel against Vercel's 500 MB Python function limit, and the service
also writes a FAISS index to local disk, which serverless discards on every
cold start. Full rationale, measured limits and config: `docs/JARVIS-HOSTING.md`.

Existing, ready to use: `deploy/Dockerfile`, `deploy/railway.toml`,
`deploy/docker-compose.yml` (bridge + celery + redis + ollama + nginx),
`deploy/nginx.conf`.

---

## 1. Auth System

### Primary Auth — Firebase + Custom Session JWT
Every user authenticates via **Firebase Auth** (email/password or phone OTP). After Firebase confirms identity, the server mints a custom **HS256 session JWT** stored as an HTTP-only cookie (`__eatalyft_session`).

```
Client                  Server
  │  Firebase login        │
  │ ──────────────────►   │  (Firebase Auth SDK)
  │  idToken               │
  │ ──POST /api/auth/session──► Verify idToken via Firebase Admin SDK
  │                        │  Mint HS256 JWT (uid, role, mustChangePassword)
  │ ◄── Set-Cookie: __eatalyft_session (httpOnly, secure) ──
  │
  │  Subsequent requests   │
  │ ──────────────────────► Middleware verifies JWT at edge (jose)
```

**Key files:**
- `src/lib/session-jwt.ts` — JWT mint/verify, cookie attributes
- `src/middleware.ts` — Edge middleware (verifies every protected request)
- `src/app/api/auth/session/route.ts` — Mints cookie after Firebase login

### Scalable Auth v2 (`src/lib/auth/`)
A parallel v2 auth layer uses bcrypt-hashed passwords stored in Firestore role collections (`riders`, `drivers`, `admins`, etc.) and issues its own access + refresh tokens (HS256, signed with `AUTH_TOKEN_SECRET`). It coexists with Firebase Auth — both are active.

**Endpoints:** `POST /api/v2/auth/signup|login|refresh|logout`, `GET /api/v2/auth/me`

### must_change_password Gate
When a Firestore admin doc has `mustChangePassword: true`, the session JWT carries that flag. The middleware detects it and redirects every request to `/admin/change-password` until cleared.

```
POST /api/admin/clear-password-flag  ← clears flag after change
```

---

## 2. Middleware (`src/middleware.ts`)

Runs at the **edge** on every request. Responsibilities:

| Step | Action |
|------|--------|
| 1 | Passthrough: public paths, static assets, login pages, `/api/*` |
| 2 | Bail if `SESSION_JWT_SECRET` not configured |
| 3 | Bail if path is not protected (`isProtectedPath()`) |
| 4 | Verify `__eatalyft_session` cookie |
| 5 | If `mustChangePassword` → redirect to `/admin/change-password` |
| 6 | If expired/invalid → redirect to role login (clears stale cookie) |
| 7 | If absent → redirect to role login with `?redirect=<path>` |
| 8 | Valid session → pass through with `Cache-Control: no-store` |

**Login redirect preservation:** unauthenticated hits on protected paths append `?redirect=<path>` to the login URL. Login pages read this param and redirect back after successful auth.

### 2a. Public / app route policy (verified 2026-10-10)

The public/app split is enforced by three modules that used to disagree
(`public-routes.ts` called `/bus` public while the middleware protected it).
They are now aligned and pinned by `tests/route-policy.test.ts`:

| Module | Responsibility |
|---|---|
| `src/lib/public-routes.ts` | `classifyRoute()` → `public` / `app` / `panel` — decides which nav chrome mounts (PublicNav / BottomNav / PanelShell) |
| `src/lib/subdomains.ts` | `isProtectedPath()`, `isPublicMarketingPath()`, `isPublicTrackingPath()` — the auth allowlist/denylist the middleware runs |
| `src/lib/auth/panel-access.ts` | `canAccessPanel()` — per-role access inside a panel prefix |
| `src/lib/services-config.ts` | Service registry — one entry drives hub, nav, footer, sitemap and `getActiveAppRoutes()` |

**Public (no session, SEO-indexed):** `/services` and `/services/{slug}-service`,
`/track` (the one public app route — non-guessable IDs, minimal
status/timeline/ETA response, rate-limited), home, about, blog, contact, FAQ,
legal, status, listings, realty, travel, trips, offers, gallery, payments.

**App (customer session required):** `/bus`, `/parcel`, `/food`, `/games`,
`/hotels`, `/esim`, `/gift-cards`, `/wallet`, `/profile`, `/user`, `/cart`,
`/checkout`, `/chat`, `/scan`, `/notifications`.

**Guard order (single, loop-free):** public marketing → public tracking →
`/service/*` → `/services/*` **308** → infra allowlist → verify
`__eatalyft_session` → protected check → `evaluateAccess()`. Unauthenticated
lands on that route's own login with `?redirect=`; authenticated with the wrong
role lands on `/unauthorized` (**403**), never a login page.

`/handyman`, `/nanny`, `/creator` and `/shop` are dual-use: they keep their
role **and** `'customer'` so a signed-in customer can still reach the booking
flow.

### 2b. Public service pages (`/services/{slug}-service`)

One **dynamic** route (`src/app/services/[slug]/page.tsx`) renders every active
service, driven by `src/lib/services-config.ts` + `src/lib/service-content.ts`.
Adding a service to the registry yields a page, unique title/description/
canonical/OG metadata, `Service` + `FAQPage` JSON-LD, and a `generateStaticParams`
entry — no new route folder. `ServiceOverview` takes `heroImage?` and falls back
to a brand gradient, so a service needs no image asset to ship.

A known **inactive** service renders a noindex "coming soon" page rather than a
404. Legacy short URLs (`/services/bus`) 308 to their `-service` equivalent via
`next.config.js redirects()` (keep that list in sync with `ACTIVE_SERVICES`;
`next.config.js` is `.js` and cannot import the TS registry). `/services/ride`
and `/services/rentals` are not in the registry and stay live as-is. The hub
(`/services`) is public and lists `ACTIVE_SERVICES` only, so turning a service
off removes it from the hub, nav copy and sitemap together.

**Known issue (pre-existing, not introduced here):** this app serves its
not-found boundary with HTTP **200** (verified: `/services/nothing-here` returns
`200`). Soft-404s are an SEO defect — worth a separate fix.

`npm run check:links` reports 31 pre-existing broken links (e.g. `/wallet`,
`/rides`, `/parcels` from `ModuleGatedDashboard`, plus missing legal pages).
None sit on the routes reclassified above.

---

## 3. Firestore Collections

| Collection | Purpose |
|---|---|
| `admins` | Admin/super-admin profiles; `mustChangePassword` flag lives here |
| `users` | Shared user index (all roles) |
| `riders` | Customer profiles (v2 auth) |
| `drivers` | Driver profiles |
| `delivery_agents` | Parcel agent profiles |
| `handymen` | Home-services profiles |
| `wallets` | One doc per uid — balance + transactions |
| `payment_requests` | Payment manifest per charge (amount, mission metadata, status) |
| `transactions` | Doc ID = the unified reference `EATALYFT-<SERVICE>[-<AGENCY>][-<BRANCH>]-<ID>`; status-driven by webhook |
| `payments` | Mirror doc clients listen to for realtime status |
| `payment_sync_outbox` | Pending mirror writes for Supabase sync |
| `mesomb_events` | Raw MeSomb webhook events (audit/dedup) — drain only |
| `notchpay_events` | Raw Notch Pay webhook events (audit + unique event-id dedup) |
| `payment_notifications` | Payment notification dedup (reference:status) |
| `auth_sessions` | v2 refresh token store |
| `user_index` | Fast email/phone → uid+role lookup |
| `app_remote_config` | Remote config pushed to mobile apps (feature flags, fares, banners) |
| `app_screen_config` | Per-app screen visibility and sort order |
| `system/settings/*` | Platform-wide settings (SEO, email, etc.) |

### app_remote_config document shape
```json
{
  "configKey": "feature_flags",
  "configValue": { "new_chat_ui": false, "parcel_v2": true },
  "targetApps": ["user", "driver", "agent", "vendor"],
  "targetRoles": [],
  "isActive": true,
  "description": "Feature toggles",
  "updatedBy": "<uid>",
  "updatedAt": "<timestamp>",
  "createdAt": "<timestamp>"
}
```

### app_screen_config document shape
```json
{
  "app": "user",
  "screenKey": "home",
  "label": "Home",
  "isVisible": true,
  "sortOrder": 0,
  "icon": "Home",
  "updatedBy": "<uid>",
  "updatedAt": "<timestamp>"
}
```
Document ID convention: `<app>_<screenKey>` (e.g. `user_home`).

---

## 4. Supabase (Payments Only)

Supabase is **not used for auth**. It is used exclusively for:
- Payment sync (Notch Pay transactions — `gateway`, `notch_reference`,
  `service_type`, `agency_*`, `branch_*` via `20261001_notchpay_multiservice.sql`)
- Mailgun configuration storage (`mailgun_api_key`, `mailgun_domain`, etc.)

**Critical rules:**
- Every Supabase client must set `persistSession: false`
- Never call `.auth.*` on any Supabase client
- Mobile apps never call Supabase directly — all writes go through Next.js API routes

---

## 5. Payments — Notch Pay (primary) + MeSomb (fallback / drain)

Notch Pay runs **directly inside the Next.js server runtime** via plain `fetch`
(`src/lib/notchpay-service.ts`, no SDK). MeSomb (`@hachther/mesomb`) remains as a
**graceful fallback** for MTN/ORANGE while Notch is unconfigured, and for
**draining** pre-cutover in-flight charges. Final payment outcomes come ONLY
from the main-app webhook, and every outcome is re-verified against the gateway
API before any money is credited.

**Gateway routing** (`src/lib/payments/providers/registry.ts` → `resolveGatewayForMethod`):

| `isNotchConfigured()` | `isMeSombConfigured()` | Method | Routes to |
|---|---|---|---|
| yes | any | MTN · ORANGE · CARD · WALLET | **Notch Pay** |
| no | yes | MTN · ORANGE | **MeSomb** (fallback) |
| no | yes | CARD · WALLET | `503 INIT_FAILED` (unsupported on fallback) |
| no | no | any | `503 INIT_FAILED` — `NoActiveGatewayError` |
| yes | any | unknown method | `400 UNSUPPORTED_METHOD` |

**Reference specification** (`src/lib/payments/reference.ts` → `buildPaymentReference`):

```text
EATALYFT-<SERVICE_TYPE>[-<AGENCY_SLUG>][-<BRANCH_SLUG>]-<UNIQUE_ID>

SERVICE_TYPE = RIDE | FOOD | PARCEL | BUS | HOTEL | RENTAL | WALLET
agency/branch segments are OPTIONAL (legacy refs keep the shorter shape)

EATALYFT-BUS-TRANSAMCAM-DOUALA-987654
EATALYFT-FOOD-PIZZAHUT-BONAPRISO-456789
EATALYFT-WALLET-USR123456-1727788800
```

The reference is the Firestore `transactions/{trxID}` doc id, the
`payment_requests.trxID`, the gateway `reference`, and `payments.reference` in
Supabase — one reconcilable key across web, PWA and the four Expo apps.

```text
(Client) POST /api/payments/initiate -> Next.js   [withAuth + KYC + rate-limit]
   -> payment_requests/{id}   (manifest)
   -> transactions/{ref}      (pending, + service/agency/branch/gateway fields)
   -> resolveGatewayForMethod(method)
        Notch configured  -> notchpayProvider
        else MeSomb       -> mesombProvider (fallback)
        neither           -> 503 INIT_FAILED
   -> card/wallet : return authorization_url, client opens hosted checkout
      mtn/orange  : chargeMobileMoney push (Notch) / makeCollect USSD (MeSomb)
   -> webhook  /api/webhook/notchpay   (or /api/webhook/mesomb when fallback)
        verify signature
        dedupe event id (notchpay_events / mesomb_events)
        retrievePayment() re-verify
        amount + currency check -> mismatch = review, no credit
        Firestore transaction:
          transactions/{ref}  -> success|failed
          payments/{ref}      -> realtime mirror
          wallets/{uid}       -> credit (ONLY here)
          payment_requests    -> SUCCESS / mission activation
        WebSocket "payment:status" -> user:{uid}
        syncPaymentFinal -> Supabase + FCM/WhatsApp
```

**Key files**
- `src/lib/payments/reference.ts` — unified reference generator/parser
  (`buildPaymentReference`, `parsePaymentReference`, `serviceTypeCode`).
- `src/lib/notchpay-service.ts` — Notch fetch wrapper (`initializePayment`,
  `chargeMobileMoney`, `retrievePayment`, `sendTransfer`) plus pure helpers
  `verifyNotchSignature`, `parseNotchEvent`, `resolveTrxID`, `mapNotchStatus`,
  `isNotchConfigured`.
- `src/lib/payments/providers/registry.ts` — `resolveGatewayForMethod`
  (Notch → MeSomb → `NoActiveGatewayError`), `hasActiveGateway`.
- `src/lib/payments/providers/notchpay.ts` · `mesomb.ts` — adapters
  (`initiate` / `deposit` / `check` / `verifyWebhook`).
- `src/app/api/payments/initiate/route.ts` — dispatch node (manifest →
  reference → gateway routing → dispatch → `processing`). Never credits wallets.
  404 ONLY for a genuinely missing `payment_requests` doc (`!pSnap.exists`);
  a NOT_FOUND/5 reaching the catch is server-side (bad path, wrong
  project/database, missing transaction doc) → 500 + support `referenceId`.
  Firestore ALREADY_EXISTS/6 (trxID collision) → 409 DUPLICATE_PAYMENT.
  Shared UI: `src/components/payments/PaymentSheet.tsx` (bottom sheet,
  method → confirm → processing → success/failed, polls
  `GET /api/transactions/:reference`, EN/FR `pay_sheet_*` keys) and
  `src/components/wallet/` primitives (balance card, quick actions,
  activity list, rail).
- `src/app/api/webhook/notchpay/route.ts` — SINGLE source of truth for Notch
  outcomes. `src/app/api/webhook/mesomb/route.ts` handles fallback/drain.
- `src/lib/payments/webhook.ts` — `verifyNotchWebhook` (+ drain MeSomb verifier).
- `src/app/payment/return/page.tsx` — hosted-checkout return; polls
  `/api/transactions/<ref>` and never trusts query params.

**Webhook verification (Notch)**
```text
x-notch-signature: HMAC_SHA256(rawBody, NOTCHPAY_WEBHOOK_HASH) -> hex
```
Rejection policy: empty body → 400; missing/invalid signature → 401 (never
enters logic). The signature carries no timestamp, so replay protection comes
from (1) event-id dedup in `notchpay_events` and (2) mandatory re-verification
via `retrievePayment()` — the webhook is a trigger, the API response is truth.

**Webhook verification (MeSomb — fallback / drain)**
```text
X-MeSomb-Webhook-Signature: t=<unix_ts>,v1=<hmac-sha256 hex>
signedPayload = `${timestamp}.${rawBody}`   secret = MESOMB_WEBHOOK_SECRET
```
Missing/empty body → 400; missing/invalid header, stale timestamp (>5 min) or a
failed constant-time compare → 401.

**Status mapping (webhook only)** — Notch `complete → success`,
`failed|canceled|expired → failed`, anything else → `processing`. MeSomb
`SUCCESSFUL|SUCCESS|COMPLETED|PAID → success`, `FAILED|FAIL|ERROR|CANCELLED|
EXPIRED → failed`, else `processing`. `event.message` is a display string and is
NEVER used for status.

**Amount integrity** — before crediting, the verified payment's `amount` and
`currency` must equal the stored `transactions/{ref}`; a mismatch marks the
transaction `review` and alerts admins instead of crediting.

**Realtime for mobile + PWA** — after commit, the webhook emits
`payment:status` to `user:{uid}` via the WebSocket engine internal endpoint
(`WEBSOCKET_INTERNAL_URL` + `WEBSOCKET_SECRET`). Firestore `payments/{ref}`
listeners remain the fallback source of truth; Redis is used for transport
dedup/cache across the engine (`safeGetJSON`/`withLock`, memory fallback).

---

## 6. API Routes

### Public (no session required)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/app-config` | Remote config for mobile apps (`?app=&role=`) |
| POST | `/api/auth/session` | Mint session cookie after Firebase login |
| DELETE | `/api/auth/session` | Clear session cookie (logout) |
| POST | `/api/v2/auth/signup\|login\|refresh\|logout` | v2 auth endpoints |

### Admin (requires valid session + admin role)
| Method | Path | Description |
|--------|------|-------------|
| GET/PATCH/DELETE | `/api/admin/app-config` | Remote config CRUD |
| GET/PATCH/POST | `/api/admin/app-screens` | App screen config CRUD |
| POST | `/api/admin/seed-app-config` | Seed default configs (idempotent) |
| POST | `/api/admin/bootstrap` | One-time superadmin provisioning |
| POST | `/api/admin/clear-password-flag` | Clear mustChangePassword |
| GET | `/api/admin/health-check` | System health |
| GET | `/api/admin/env-vars` | List env var status |

---

## 7. Remote App Config System

Mobile apps call `GET /api/app-config?app=<appType>&role=<role>` on launch. The response is cached for 60 seconds.

### Default Config Keys

| Key | Description |
|-----|-------------|
| `maintenance_mode` | `{enabled, message}` — blocks app if enabled |
| `feature_flags` | Key→boolean toggles for in-progress features |
| `app_banner` | `{show, text, color, url}` — promotional banner |
| `min_app_version` | `{user, driver, agent, vendor}` — force-update gate |
| `support_contact` | `{phone, whatsapp}` — overrides hardcoded support links |
| `ride_config` | `{base_fare, per_km, currency}` — fare computation |
| `delivery_config` | `{min_order, delivery_fee_base}` — delivery settings |

### Admin UI
- `/admin/app-config` — Manage all config keys with section-based UI
- `/admin/app-screens` — Control screen visibility and ordering per app

### Mobile Boot Sequence
```
1. Show splash screen
2. Check Firebase Auth session → if absent → login screen
3. POST /api/auth/session to mint cookie
4. GET /api/app-config?app=<type>&role=<role>
5. Check maintenance_mode → block app if enabled
6. Check min_app_version → show force-update if below minimum
7. GET /api/admin/app-screens (via admin route or public endpoint per app)
8. Apply screen config to navigation
9. Hide splash → show app
```

---

## 8. Real-time Communication

The **WebSocket Engine** (`npm run websocket`, exported as `startWebSocketServer`
in `server/websocket.js`; also booted by `server/dev-server.js` for local dev on
port 3001) handles:
- Live ride/parcel tracking (GPS updates from driver app)
- Order status changes
- WhatsApp CRM inbox updates (`wa:message:new`, `wa:message:status`)
- Payment status pushes (`payment:status` → `user:{uid}` room)
- Admin activity feed / system flush broadcasts

WebSocket events flow: `Mobile → Socket.IO engine → Next.js (internal /internal/emit) → Client`.
`/internal/*` endpoints are guarded by `WEBSOCKET_SECRET` (`x-ws-secret`). The
engine pairs with Redis (`safeGetJSON`/`safeSetJSON`, in-memory fallback) so
cached data invalidates consistently on mobile and PWA.

---

## 9. External Services

| Service | Purpose | Notes |
|---------|---------|-------|
| Firebase Auth | Primary user authentication | All roles |
| Firestore | Primary database | Real-time, rules-based |
| Firebase Admin SDK | Server-side auth + Firestore | Never import in client code |
| Supabase | Payment sync + email config | `persistSession: false` always |
| MeSomb | Mobile money payments (XAF) — in-app SDK | Webhook on main app URL; all monetary values are integers |
| Mailgun | Transactional email | Config stored in Supabase |
| Meta WhatsApp Cloud API | All WhatsApp notifications | `src/lib/meta-whatsapp.ts` |
| Google Maps | Maps, routing, geocoding | |
| AWS S3 | File storage | |
| Google Genkit / Gemini | AI chat (Elyft AI) | |

---

## 10. Deployment

- **Web**: Vercel (Next.js 15) — `npm run build`
- **WebSocket**: Standalone Node.js (`npm run websocket`) — must bind to `0.0.0.0`
- **Payments**: no microservice — MeSomb SDK runs in-API; webhook targets `POST /api/webhook/mesomb` on the main URL
- **Mobile**: Expo EAS Build (4 apps: User, Driver, Agent, Vendor)
- **Subdomains**: `admin.eatalyft.cm` → `/admin`, `agency.eatalyft.cm` → `/agency`, etc. (rewritten in middleware)

---

## 11. Security Rules

1. Firebase Admin SDK is **server-side only** — never imported in client components or mobile code
2. `__eatalyft_session` is **HTTP-only** — never accessible from JavaScript
3. All monetary values in **integer minor units** (XAF: 0 decimals, most others: 2) — never floats; XAF is the base currency
4. Session token rotation: each v2 refresh token is single-use
5. `mustChangePassword` gate forces password reset before any dashboard access
6. Passwords hashed with bcrypt (cost factor 12) — never stored in plaintext
7. Homepage `/` must **never redirect** — always accessible regardless of auth state

---

## 12. SEO & Performance

### Single source of metadata

- `src/lib/seo-config.ts` is the **only** metadata hub: `PageSeoKey` union, `PAGE_SEO` map (title/description/keywords/canonical/noindex), `buildMetadata()`, `FAQ_SCHEMA`, `BREADCRUMB_SCHEMA`, `SERVICE_SCHEMAS`, `serviceSchema()`.
- `buildMetadata()` emits `title: { absolute }` so the root layout template `%s | EataLyft` never double-appends; pages using inline metadata must use `title: { absolute }` too.
- Root default title/template/languages live in `src/app/layout.tsx`, which also reads `GOOGLE_SITE_VERIFICATION` from env.
- Dynamic blog post metadata lives in its own `generateMetadata` (`src/app/blog/[slug]/page.tsx`).

### Crawl control layers (keep in sync!)

| Layer | File | Responsibility |
|---|---|---|
| robots.txt | `src/app/robots.ts` | Authoritative allow/disallow, sitemap URL |
| sitemap.xml | `src/app/sitemap.ts` | Indexable URLs only (public marketing + blog) |
| X-Robots-Tag header | `next.config.js` `headers()` | Server-level noindex for private/auth/transactional routes; `/realty` stays indexable |
| per-page noindex | `PAGE_SEO` configs with `noindex: true` | Auth/role pages |
| dynamic noindex | `robots` field in per-page metadata (e.g. `/bento`) | Isolated demo page |

**Rule:** every public marketing page is indexable; nothing under `/user`, `/auth`, auth/role flows, dashboards, checkout/wallet/chat, or transactional/tracking URLs is indexable. Update all four layers together when routes change.

### Schema strategy

- **Global graph** (`src/components/StructuredData.tsx`): Organization (logo/sameAs/contact), WebSite, MobileApplication, SiteNavigationElement, ItemList. **No fabricated ratings anywhere.**
- **Per-page schema** (`src/components/seo/jsonld.tsx`): `JsonLd` generic + `ServiceSchema`; wired into `/ride /food /parcel /bus /travel /hotels /realty /gift-cards /esim` layouts (BreadcrumbList + Service), `/faq` (FAQPage).
- **Article schema**: blog posts emit `BlogPosting` already.
- `sameAs` must resolve to real profiles (see `BACKLINK-PLAN.md`).

### OG images

- Branded builder `src/lib/og-image.tsx` → reused by root + per-route `opengraph-image.tsx` (edge, 1200×630, PNG). Add a new `opengraph-image.tsx` per key route; remove any favicon-as-OG references.

### HTTPS & headers

`next.config.js` sets HSTS (includes `preload`), CSP `upgrade-insecure-requests; frame-ancestors 'self'`, nosniff/SAMEORIGIN/Referrer/x-xss/permissions, http→https 301, www→apex 301.

### Link integrity (CI)

`scripts/check-links.mjs` (static, zero-dep, dynamic-route aware) runs on every push/PR via `.github/workflows/link-check.yml` and locally via `npm run check:links`. Branded 404 at `src/app/not-found.tsx` (role-aware CTA).

### i18n & hreflang

The site switches EN/FR client-side (`src/lib/i18n.tsx`) with **no per-language URLs** → self-canonicals only; hreflang is intentionally not emitted. If `/fr` routes are added, wire hreflang `en/fr/x-default` then.

### Full audit

See `SEO-AUDIT.md` (before/after across all 16 checklist items), `SEARCH-CONSOLE-SETUP.md`, `BACKLINK-PLAN.md`.

---

## 13. Multi-Currency (FX)

XAF stays the base/default currency (pegged to EUR at 655.957). Firestore is authoritative for FX data; Supabase tables are the mirror + SQL analytics store (§3 pattern).

### Schema (`supabase/migrations/20260920_multi_currency.sql`, reverse in `..._reverse.sql`)
- `currencies` catalog (17 seeded, XAF `is_base`), `exchange_rates` (one row per pair, `NUMERIC(24,10)`), append-only `exchange_rate_history` (trigger `trg_exchange_rates_audit`, actor via `app.actor_id`/`app.change_reason`), `fx_margins` (NULL/NULL = global default), `country_currency_map` (33 rows), `user_currency_preferences`, `wallet_balances` (per-currency minor-unit mirrors; backfill only, legacy columns untouched).
- Fixed BEAC pegs seeded as `is_manual_override` (EUR↔XAF/XOF 655.957, XAF↔XOF 1) — the engine never overwrites them. FX RBAC seeds + `fx_*` knobs in `app_settings`.
- RLS: public read on catalog/rates/country map; finance on history/margins/prefs/balances; admin writes; no client writes to history.

### Rate engine (`src/lib/fx/`)
- Provider seam `providers/registry.ts` (mirrors payments registry): `ecb` (keyless ECB feed, EUR pivot) → `beac_peg` fallback (never dark).
- `engine.ts`: single-flight lock, freshness short-circuit, EUR-pivot crosses (pivot↔C, C↔XAF, C↔XOF), override immunity, deviation-guard rejection.
- `quotes.ts`: HMAC-SHA256 signed quotes (TTL default 60s, `FX_QUOTE_SECRET` else `ADMIN_SECRET`), spread + fixed-fee + min/max, stale-rate refusal, idempotency keys, `verifySignedQuote` for consumers.
- `wallets.ts`: per-currency balances, credit/debit, `convertWithQuote` (atomic + replay-protected). `geo.ts`: pure detection chain. `store.ts`: Firestore-first persistence, Supabase mirror, Redis cache-aside.
- Types extended: `src/types/database.types.ts` (7 tables), `Wallet.currency` widened + `WalletBalance` in `src/lib/auth/types.ts`, FX group in `src/lib/permissions.ts`, `currency` passthrough in `payment-sync.ts`, currency/country options in `mesomb-service.ts` (defaults XAF/CM).

### Routes
- Public: `GET /api/fx/rates`, `POST /api/fx/quote`, `GET /api/fx/detect`, `GET /api/fx/currencies`, `GET|POST /api/fx/refresh` (cron via `ADMIN_SECRET`/`CRON_SECRET` bearer, or admin with `rates:override`; Vercel cron `0 0 * * *` — daily, UTC — in `vercel.json`).
- Authed users: `GET|POST /api/fx/preference`, `GET /api/wallet/balances`, `POST /api/wallet/convert` (consumes signed quotes).
- Admin: `GET /api/admin/fx/overview` (`currencies:view`), `POST /api/admin/fx/override` (`rates:override`), `POST /api/admin/fx/margins` (`fx_margins:manage`); console at `/admin/currencies` (sidebar: FX & Currencies).

### UI
- `CurrencyProvider` (`src/lib/currency.tsx`, mounted in root layout): manual → server preference → geo-detect → XAF; `formatXaf`/`convertMinor` helpers, locale follows EN/FR.
- `CurrencyToggle` in `SiteNav` (desktop + mobile); marketing `RateCalculator` prices off live rates with offline fallback.

### Setup & tests
- Env: `FX_QUOTE_SECRET`, `CRON_SECRET` (see `.env.example`). After `npx supabase db push` + `firebase deploy --only firestore:rules`, fire one cycle: `POST /api/fx/refresh` with the admin secret and `{"force":true}`.
- Tests: `npm run test:unit` runs `tests/` (`fx-ecb`, `fx-quotes`, `fx-geo`, plus existing preferences).

---

## 14. Design System (Panels UI)

Eatalyft red brand (`--el-brand-primary` #DC2626 light / #EF4444 dark), light/dark themes,
Poppins, 4px spacing, motion 100/200/300ms. No raw hex in components — tokens only
(`bg-brand`, `text-brand-fg`, `shadow-glow-brand`, …). Panel map: `PANELS-AUDIT.md`.

### Button system
- `src/components/ui/button.tsx` — base variants (`default`, `primary`, `secondary`,
  `outline`, `ghost`, `destructive`, `success`, `link`) + sizes (`xs`–`lg`, `icon*`).
- `src/components/ui/motion-button.tsx` — `MotionButton`: hover lift −1px + brand glow,
  press 0.97, shimmer on primary CTAs, arrow-slide option, tap ripple, width-locked
  loading spinner, checkmark success morph, error shake (no remount), 44px targets,
  reduced-motion degrades to fades, transform/opacity only.

### PanelShell (`src/components/shell/`)
- `panel-config.ts` — ONE typed nav config per panel (13 ops panels). Items declare
  `permission`; the shell hides denied items (UX only — every route still verifies
  server-side via layout guards / `withAdminAuth`, unchanged).
- `PanelShell.tsx` — sidebar + topbar + content + shared mobile drawer + shared
  bottom pill nav (≤5, optional raised `centerAction` for Live/online toggles) +
  global Cmd+K. Duplicate `#main-content` removed (root layout is the sole skip
  target).
- `PanelSidebar.tsx` — collapse w/ persisted state, animated active pill, collapsed
  tooltips, sub-menus, badges, search filter, persisted favorites, profile footer.
- `PanelTopbar.tsx` — breadcrumbs, palette trigger, notifications, currency
  selector, EN/FR, theme, wallet chip, profile menu. Sticky chrome + safe-top
  moved to the PanelShell top row (notch/standalone status-bar clearance).
- `CommandPalette.tsx` — cmdk dialog fed by nav config + caller actions.
- Adopted by: admin, agency, station, vendor, shop-dashboard, dispatch, ledger,
  hotel, handyman, nanny, creator. Agent + driver keep bespoke shells (RTDB presence
  lifecycle, chrome-less mission pages — see PANELS-AUDIT.md). Customer app keeps
  `BottomNav`. Panels that own presence toggles (station, agency, hotel, handyman,
  nanny) keep their per-page floating mobile pills instead of the shell pill
  (`bottomTabs: []`); all pills now clear `env(safe-area-inset-bottom)` and use
  `md:hidden` (tablet = sidebar only, no double-nav). Hotel's pill is mounted in
  the hotel layout so every hotel page has mobile nav.

### Shared navigation primitives (`src/components/nav/`)
One source for cross-cutting mobile nav behavior, reused by marketing, the PWA
user app, PanelShell and the bespoke role shells:
- `hooks.ts` — `useIsRtl` (dir-aware drawer sides), `useLockBodyScroll` (fixed-body
  pattern preserving scroll), `useFocusTrap` (traps Tab, restores focus on close),
  `useBottomNavVisibility` (keyboard/visualViewport + hide-on-scroll for pills).
- `animated-hamburger.tsx` — three-line → X morph (transform/opacity only),
  `prefers-reduced-motion` crossfade, `aria-expanded`/`aria-controls`.
- `mobile-nav-drawer.tsx` — slide-in drawer + backdrop (200–240ms ease-out),
  swipe-to-close (directional), ESC, scroll lock, focus trap, safe-area padding,
  RTL-aware side resolution. Replaces radix `Sheet` usages in site-nav / header /
  PanelShell.
- `bottom-pill-nav.tsx` — floating pill (safe-area padded, keyboard/scroll hide,
  badge-safe, reduced-motion aware) with optional raised `centerAction`. Replaces
  the divergent flat tab bars (customer app, PanelShell).
- Breakpoint contract: ≥1024 desktop full nav → 768–1023 one condensed surface
  (tablet = sidebar for panels; drawer for marketing) → <768 hamburger drawer +
  pill. Never sidebar + pill simultaneously.

### Admin console (`src/components/admin/` + `/admin/**`)
- Primitives: `admin-ui.tsx` (`AdminTable` w/ search/CSV/bulk/skeleton/empty/error,
  `StatusBadge`, `ConfirmDialog`, `tx()` EN-with-fallback helper), `registry-page.tsx`
  (generic CRUD), `use-admin-api.ts` (token fetch).
- Backends: generic registry (`ip_blocklist`, `rate_limit_rules`, `payment_providers`,
  `payment_routing_rules` — mutations audit-logged), security readers (sessions +
  revoke, deleted archive with mandatory view audit, audit-logs, fraud triage),
  fintech readers (transfers/refunds, bounded reconciliation, wallet mirror),
  webhooks log, FX countries editor, homepage CMS, languages coverage, maintenance flag.
- New permission: `deleted_accounts:view` (Security group in `src/lib/permissions.ts`).
- Redirect: `/admin/modules` → `/admin/settings/modules` (301, `next.config.js`).

### QA bar (Phase 5)
- Tokens: new/edited files use semantic tokens only (`text-brand-fg` on brand fills);
  pre-existing violations untouched. `bg-black/50` scrim kept (overlay convention).
- i18n: ~150 `adm_*`/`pg_*`/`admin_*` keys in EN+FR; `tx()` falls back to English so
  missing keys never render raw. Boundary: technical field labels/values and the
  registry match-JSON stay English by design.
- A11y: named controls (aria-labels, not placeholders), focus-visible brand rings,
  44px targets (icon buttons, tabs, toggles), 32px pin utilities (WCAG AA-passing),
  `aria-current="page"`, dialog roles, `aria-busy` skeletons, live-region-free toasts.
- Responsive: 360px (drawer + tabs + truncating breadcrumbs) to 1920px (max-w-7xl);
  fixed sidebar widths (264/76px) → no layout shift on collapse; tables scroll-x;
  App Router route-splits heavy admin pages (no extra lazy config needed).

---

## 15. KYC / Identity Verification (Didit)

XAF base untouched. Firebase UIDs key all KYC rows (TEXT), mirroring the FX
prefs pattern: per-user reads go through the API (service role + Firebase
verifyToken), never raw SQL. Full provider research: `KYC-INTEGRATION.md`.

### Schema (`supabase/migrations/20260920_kyc_didit.sql` + reverse)
- `kyc_profiles` (canonical: status/tier/attempts), `kyc_sessions` (unique
  provider session id, env, tier_target), `kyc_results` (check flags + AES PII
  only — never images/selfies — with retention deadline), `kyc_webhook_events`
  (unique event_id, encrypted payload), `kyc_review_actions`, `kyc_tier_limits`
  (seeded 0/1/2 XAF), `integration_credentials` vault (deny-all RLS).
- `profiles.kyc_status/kyc_tier` via `firebase_uid` join (fast checks).
- RLS deny-by-default + REVOKE; service role only. RBAC seeds
  (`kyc:view/review/configure`); app-settings knobs (attempts, cooldown,
  retention, workflow IDs).

### Provider seam (`src/lib/kyc/`)
- `types.ts`: `KycProvider` (createSession/getSession/parseWebhook/
  verifySignature/mapStatus), case-normalized `mapProviderStatus`, `mayTransition`
  downgrade guard. `providers/registry.ts`, `providers/didit.ts` (v3 API,
  V2-canonical → raw → Simple verification, timestamp freshness, V3 plural-array
  decision scan), `credentials.ts` (AES-256-GCM vault read, masked display, env
  fallback, short cache), `service.ts` (profiles, start/retry with cooldown,
  webhook application with confirm-before-grant + fail-closed review, Firestore
  legacy mirror driving the existing banner), `gating.ts` (`requireKycTier` +
  limits + bounded spend scan), `notify.ts` (FCM fan-out).

### Routes
- Users: `POST /api/kyc/start|retry` (attempt/cooldown, Didit vendor_data
  idempotency mirrored), `GET /api/kyc/status` (internal statuses only).
- `POST /api/webhooks/didit` (public): IP blocklist (CIDR, most-recent wins) +
  rate limit → raw-body verify → 5-min freshness → env match → unique event
  insert BEFORE processing → stored-record session match → guards → 200-fast.
- Gated (additive, pre-write): wallet credit/debit/transfer/convert
  (cross-currency convert = international → tier 2), payments initiate.
  Gift/eSIM/ticket/payout/card keys reserved in the gate for one-line adoption.
- Admin: queue (filtered + view-audited), session detail (timeline + audited
  view), review (reason-gated approve/decline), settings (knobs + limits;
  keys live in the vault). Users table/edit + deleted archive carry KYC
  status/tier snapshots (no raw docs).

### UI + vault
- `/profile/verify` (hosted flow), `/kyc/return` (polls server truth),
  Profile row, `KycGateCta` on wallet/send, `kyc_*` EN/FR strings. Mobile:
  per-call `callback` override (`eatalyft://kyc/return`) + status polling.
- `/admin/system/third-party`: per-provider cards, strict env split, write-only
  masked secrets, password re-auth → 10-min unlock token for writes/tests,
  rotation, revocation, free Didit 404-probe test, webhook URL copy. Super-admin
  by default (`integrations:manage` delegable). Legacy plaintext integrations
  page untouched, cross-linked.

### Env + tests
- Env: `KYC_ENVIRONMENT`, `KYC_MASTER_KEY`, `DIDIT_API_KEY`,
  `KYC_WORKFLOW_TIER1/2`, `DIDIT_WEBHOOK_SECRET`, `KYC_RETURN_URL` (.env.example).
- `npm run test:unit`: `kyc-status-machine` (all docs statuses, downgrade guard),  `kyc-didit` (V2/raw/simple vectors, fake-signature close, timestamp bounds,
  envelope validation), `kyc-vault` (GCM round-trip/randomness/wrong-key,
  masking, unlock issue/verify/expiry/tamper).
- Manual matrix (needs backends): sandbox verify → webhook → tier flip; decline/
  review/resubmitted/expired paths; replayed event (no double processing);
  out-of-order events (stale ignored, no downgrade); over-limit transfer →
  `KYC_*` errors; user A cannot read user B (API 401/empty + RLS deny);
  secrets absent from responses/logs (audit shows metadata only); non-superadmin
  blocked from vault without grant; mobile deep-link return; sandbox payload
  against production (ENV_MISMATCH 401).

---

## 16. Mobile platform + marketplace (Expo + PWA)

Monorepo: `pnpm-workspace.yaml` + `turbo.json` (npm root untouched);
`packages/` — types, utils (minor-unit math, shared Zod), i18n (EN/FR +
parity helper), api-client (typed FX/KYC/wallet/locations/listings/hotels,
token injection, backoff), auth (secure-store sessions, guarded biometrics),
ui (same `el-*` values, Reanimated Button). `mobile/*` stays until
`scripts/mobile-to-monorepo.mjs` runs (dry-run first). SDK upgrades via
`mobile/EXPO-UPGRADE.md` (`expo upgrade`, never blind pins). Env/channel
strategy: `mobile/EAS-STRATEGY.md`. Full audit: `MOBILE-AUDIT.md`.

### User app parity (`mobile/customer` + `mobile/shared`)
- `shared/fx.ts` (geo-detect → server preference → manual, live board,
  signed quotes + countdowns, minor formatting), `shared/kyc.ts`,
  `shared/security.ts` (secure-store PIN, optional biometrics/jailbreak/
  screenshot modules), `shared/updates.ts` (OTA contract), `shared/locale.ts`
  (EN/FR for new screens), `shared/logger.ts` (secret-redacting),
  `shared/sentry.ts` + `ErrorBoundary.tsx` (both apps), transport-only retry
  in `shared/api.ts`.
- Screens: KYC (in-app browser + `eatalyft://kyc/return` listener + polling),
  wallet convert/send, currency picker, account deletion (soft-delete API +
  login block), listings browse, hotel search/book/trips.
- Backend additions: `POST /api/user/request-deletion`, `deleted` block in
  v2 login (mirrors `suspended`), phone OTP (`/api/auth/otp/*`, WhatsApp).

### Locations + Realtor (`apps/eatalyft-realtor`)
- Migration `20260920_locations` (+reverse): countries/cities/neighborhoods,
  enabled flags, RLS public-enabled-read, CEMAC+neighbors seed.
- Public APIs + admin CRUD (`/api/admin/locations`, console in Phase 4 set).
- App: welcome → email/password + WhatsApp OTP → market picker (API registry
  + GPS auto-detect + override) → profile setup (`realtors/{uid}`) →
  mandatory KYC (own scheme `eatalyft-realtor://kyc/return`) → dashboard
  (real KPIs, publishing lock banner), listings manager, wizard (draft
  autosave, compressed picks, offline photo outbox), inbox (copy-to-clipboard
  quick replies), stays, full profile (payouts editing, delete).

### Listings marketplace
- Migration `20260920_listings` (+reverse): PostGIS `listings`, inquiries
  (contact revealed to participants only), reports, viewings, `listing-photos`
  bucket, per-tier live caps. Radius = bbox (exact distance client-side).
- APIs: public browse (+owner scope, FX-converted display price), gated create
  (realtor + VERIFIED + enabled location + cap; duplicates auto-`flagged`),
  owner PATCH/retire/duplicate, inquiries, reports, viewings (+owner feed),
  service-role photo upload (5MB, 12 max).
- PWA `/listings` + `/listings/[id]`; admin Locations/Moderation/Realtors/
  Reports pages + sidebar links.

### Hotels (booking.com-style)
- Migration `20260920_hotels` (+reverse): properties, rooms, rate plans,
  per-night availability, 15-min holds, idempotent bookings, ledger payments,
  cancellation policies, completed-stay-only reviews, manager payouts +
  `hold_hotel_inventory()` (`FOR UPDATE` row locks, piggyback expiry).
- Guest APIs: search (filters/sort/map coords), detail (+dated rates),
  hold (KYC-gated estimate), book (idempotent → reprice → gate → wallet
  debit → booking + commission/payout rows → hold consumed; compensating
  refund on failure), trips, policy cancel + wallet refund, completed-stay
  reviews. XAF charging v1.
- Manager APIs: properties/rooms/rates/availability-bulk (booked untouched),
  reservations + check-in/out (payout →payable), earnings. Admin: properties,
  bookings (cancel/dispute/resolve/refund — payouts perm), payouts (+commission
  editor), reviews + dispute surfacing. All audited.
- PWA `/hotels`, `/hotels/[id]`, `/hotels/trips`; manager pages (property,
  availability, reservations, earnings; nav wired); user app native
  search/book/trips + entry on legacy tab; realtor Stays tab.

### Quality (Phase 6)
- `tests/mobile-contracts.test.ts` (money math, schemas, i18n parity) in
  `npm run test:unit`; `maestro/flows/*` (signup, KYC gating, listing,
  hotel, send/currency/delete); `.github/workflows/mobile.yml` (unit +
  per-app `expo-doctor` + manual preview builds).
- Store readiness: `mobile/STORE-LISTING.md`. Honest ledger: `BUG-REPORT.md`
  (found-fixed table, open verification list, known limitations, rollout log).

---

## 17. WhatsApp OTP signup (Meta Cloud API)

Phone → OTP → profile → dashboard. Firebase Auth + Supabase stay the stack;
KYC remains post-signup (tier gating untouched). Full provider research:
`WHATSAPP-OTP.md` (endpoint, auth templates, webhook handshake/signature,
statuses, error taxonomy).

### Schema (`supabase/migrations/20260920_otp_signup.sql` + reverse)
- `otp_requests` (hash-only codes, masked phones, country, delivery ticks),
  `otp_blocks` (phone/ip/device/country + strikes), `signup_sessions`
  (rotating token hash + profile payload), `reserved_phones` (registered +
  deleted numbers stay taken). Deny-all RLS, service-role only.
- `purge_expired_otp()` janitor; knobs + `otp:*` RBAC seeds. Deleted-account
  numbers are reserved at deletion time.

### Core (`src/lib/otp/`)
- `crypto.ts` (CSPRNG, HMAC hash, timing-safe compare, phone hash/mask,
  single-use state-bound signup tokens), `phone.ts` (libphonenumber E.164 —
  requires `npm i libphonenumber-js`), `config.ts` (cached admin knobs),
  `store.ts` (hash-keyed Supabase CRUD), `abuse.ts` (Redis-hot + persisted
  blocks, escalation ladder, shared 3-strikes IP rule), `errors.ts` (Meta
  error taxonomy), `flow.ts` (request/verify/profile/activate state machine;
  registered numbers get a same-UX login code — no enumeration).
- `channels.ts`: `OtpChannel` seam + `WhatsAppChannel` (auth template, code
  in body + button params, TRANSIENT-only retry, fallback signaling),
  SMS/email honest stubs, spend cap + anomaly auto-pause with admin alerts.
- `integrity.ts` (Turnstile verify, Play Integrity JWT via Google JWKS,
  App Attest shape check), `edge.ts` (Upstash REST block check for
  middleware, fail-open).

### Routes + webhook
- `POST /api/auth/signup/{phone,verify,profile,complete}` — zod, rate
  limits, Turnstile/integrity/device gates, generic responses pre-ownership.
  Web sessions get the HTTP-only cookie; mobile gets a custom token.
- OTP delivery ticks hook into the live `/api/webhooks/whatsapp` status
  handler (Redis-deduped, best-effort); no second endpoint.
- Middleware checks the shared block store first on auth entry paths
  (edge-safe, fail-open; API routes enforce authoritatively).

### UI + admin
- PWA `/signup` (geo-detected country, dial map, script-loaded Turnstile,
  6-box OTP with paste/autofill/countdown/attempts/blocked states, short
  profile stepper, success → dashboard; ~30 EN/FR `otp_*` keys).
- Expo customer `app/signup/*` (same flow, deep-link resume
  `eatalyft://signup`, secure Firebase persistence), entry on welcome.
- Admin (`otp:view`/`otp:manage`): settings (all knobs incl. templates,
  channels, whitelist, integrity toggle), masked logs, blocks (live
  countdowns, unblock), analytics (verify/delivery rates, cost, failure mix).
  Sidebar under Security & Compliance. Secrets live in the vault/env —
  never in responses, logs, or `NEXT_PUBLIC_*`.

### Env + tests
- Env: Meta sender set (`WHATSAPP_*`), `TURNSTILE_*`,
  `UPSTASH_REDIS_*` (optional), `OTP_INTEGRITY_PACKAGES`, plus
  `npm i libphonenumber-js`.
- `tests/otp-core.test.ts` in `npm run test:unit` (CSPRNG/hash/tamper,
  masking, token issue/parse/expiry, ladder, Meta taxonomy).
- Manual matrix (needs backends): correct/wrong/expired/reused/6th-attempt
  codes; 3-sends-then-block with countdown; escalation 1h→6h→24h; IP interplay;
  concurrent resends (single live code); forged webhook (401); duplicate
  webhook (no-op); skipped/replayed signup token (409/401); registered number
  → login path without enumeration; template-paused + offline-number fallbacks;
  mobile deep-link resume; cookie vs custom-token sessions; sandbox→prod switch.

## 18. Release engineering (push-ready)

- `ENV-REGISTRY.md` — single source of truth for every env var (scope, req/opt,
  secret/config/vault, used-by, obtain-from) + change protocol.
- `src/lib/env.ts` — typed schema; placeholders count as missing; boot-critical
  keys fail fast (`MISSING_ENV: KEY (used by: …, purpose: …)`, never values)
  via `instrumentation.ts` (skipped during `next build`); `envStatus()` powers
  `GET /api/health/env` (names + booleans only) and `npm run env:check`.
- `.env.example` extended to the full registry; all four `mobile/*/.env.example`
  scrubbed to placeholders (real Firebase/Maps keys removed — rotate the Maps
  key, it was committed); `.gitignore` += `google-services.json`,
  `GoogleService-Info.plist`, `.expo/`; `scripts/scan-secrets.mjs` + pre-commit
  hook (`.githooks/`, `git config core.hooksPath .githooks`) + `secret-scan` CI.
- Auth hardening in `FIXES.md`: shared password policy (v2 signup + OTP secret),
  atomic email claim (`user_index_claims`, race → 409), OTP typo/IP-block
  decoupling + success reset, `?redirect=` preserved through `useLogin`.
- `ENDPOINTS.md` — release route map + `npm run smoke` (status-code smoke,
  invalid input only, no secrets/money movement).
- Tests: `tests/auth-fixes.test.ts`, `tests/env-registry.test.ts` in
  `npm run test:unit`. Unverifiable here (shell dead): typecheck, unit run,
  smoke run, parallel-signup race probe, OTP lockout matrix, login redirect
  matrix — owner runs per ENDPOINTS.md checklist before push.

## 19. Unified notifications + realtor panel (Phases 1–7)

- Spec + verified platform facts: `NOTIFICATIONS.md` (RFC 8030/8292, Apple
  install-gated iOS push, Expo APNs/FCM, Android 13 `POST_NOTIFICATIONS`,
  Supabase Realtime broadcast/RLS). QA: `TEST-REPORT.md`.
- Store: Firestore authoritative (`notifications/{uid}/items`, prefs, tokens,
  templates, routing, deliveries, sounds, dedupe, dead-letter; rules own-read,
  server-write) + Supabase `notifications_mirror` analytics. One entry point:
  `notifyEvent()` in `src/lib/notify/service.ts` extends legacy `notifyUser()`
  (whatsapp/fcm/email) — never forked.
- Matrix (`matrix.ts` + admin overrides in `notification_routing/*`): event →
  channels/priority/category/roles/quiet-bypass/sound/escalation. Templates
  EN/FR server-rendered, admin-overridable (`notification_templates/*`, 60s
  cache). Prefs + quiet hours enforced server-side; urgent bypass explicit-only.
- Push senders: Web Push/VAPID (`web-push`), Expo Push Service (tickets +
  receipts, prune on `DeviceNotRegistered`), FCM-direct (firebase-admin);
  keys vault-first (`webpush`/`expo_push` catalog) env-fallback. Token
  lifecycle: register on login, revoke on logout/deletion, prune on 404/410.
- In-app: `NotificationBell` in every `PanelTopbar`, `useNotifyCenter`
  (Supabase broadcast → 15s poll → cross-tab sync), `/notifications` APIs.
- Dispatch: lifecycle hooks (`order.placed/confirmed/assigned/delivered`,
  `ride.*`) across 12 service routes; `NewOrderAlertHost` (popup, urgent loop
  ≤120s, title flash, ack); `/api/dispatch/alerts` + 5-min admin escalation;
  party-guarded `/api/orders/transition`.
- Realtor: submit → moderation → approve/reject (+reason) → `listing.live`
  to savers + saved-search matches; inquiry/viewing/booking flows with
  both-side realtime; contact reveal (E.164, Verified-only-KYC, visibility,
  country kill-switch, logged + rate-limited); post-interaction ratings
  (moderated, hidden until ≥1); photo cap 20 + captions; PWA `/realtor/*`
  panel (desktop sidebar + mobile pill, role wired through 12 routing files).
- Prompts: one `PromptManager` queue (cookie → install → notify → location),
  legacy timer banner retired (choices migrated); mobile pre-prompts + Settings
  escape hatch. Admin: `/admin/notify/*` (settings/templates/sounds/
  broadcast/logs) + vault cards; `notifications:view/manage/broadcast`.
- Tests: `notify-core` (13), `notify-push` (5), `dispatch-alerts` (2),
  `listing-workflow` (3), `prompt-manager` (4); smoke 30+ checks; live matrix
  in TEST-REPORT.md (owner-run).

---

## 20. Monolith consolidation log (Phase 1, 2026-10-02)

Only JARVIS / Elyft AI remains a separate service (`eatalyft-jarvis/`,
`JARVIS_URL`). Everything else executes in this Next.js app.

### Retired
| Removed | Replaced by |
|---|---|
| `mesomb-microservice/` (Express: `src/index.js`, `routes/`, `services/`, `config/`) — deleted | Native in-system execution: `src/lib/mesomb-service.ts` (MeSomb SDK) + `src/lib/notchpay-service.ts` (fetch) + adapters in `src/lib/payments/providers/` |
| Proxy-first Railway calls in 9 routes (`/api/rides/request|accept|complete`, `/api/services/food/create|complete|admin-assign`, `/api/services/parcel/create|complete|admin-assign`) | In-app Firebase Admin SDK logic (was already the fallback; now the only path) |
| `proxyToService` + `RIDE/FOOD/PARCEL_API_URL` in `src/lib/api-config.ts` | Retired stub (exports empty strings + null-proxy for stale imports) |
| External fallback in `src/lib/mesomb-client.ts` (`callMicroservice`, gateway-block retry) | Direct native calls; `refundTransaction` returns `REFUND_REQUIRES_GATEWAY` (manual gateway reversals) |
| Microservice `/health` pings in `src/lib/health-checker.ts` | In-app table checks (Supabase) + gateway probes |
| `RIDE_API_URL`/`FOOD_API_URL`/`PARCEL_API_URL` in `/api/admin/env-vars` manifest | Removed (monolith needs no service URLs) |

### Env vars retired
`MESOMB_MICROSERVICE_URL`, `MESOMB_SERVICE_KEY`, `EATAPAY_INTERNAL_KEY`,
`USE_EXTERNAL_PAYMENT_SERVICE`, `RIDE_API_URL`, `FOOD_API_URL`,
`PARCEL_API_URL` (removed from `src/lib/env.ts`, `.env.example`,
`ENV-REGISTRY.md`; §11 rewritten as a retirement notice).

### Webhook hardening (kept, in-app)
- Notch: `x-notch-signature = HMAC-SHA256 hex(raw body, NOTCHPAY_WEBHOOK_HASH)`,
  constant-time compare, 401 on mismatch; replay protection = event-id dedup
  (`notchpay_events` + `gateway_webhook_events`) + mandatory
  `retrievePayment()` re-verify before any credit.
- MeSomb: `t=<ts>,v1=<hmac>` over `${ts}.${rawBody}`, 5-min freshness, constant-time.
- Verified against developer.notchpay.co (verify page + transfers/retrieve
  OpenAPI): header name, hash-key scheme, `POST /transfers` + `X-Grant`,
  `GET /payments/{ref}` (202/401/404), `GET /transfers/{ref}`.

---

## 21. Payment gateway layer (Phase 2)

> **Status: CODE live, POSTGRES UNAPPLIED.** Notch Pay/MeSomb execute in-process
> and are verified. The payment_providers / payment_attempts /
> gateway_webhook_events tables and their RLS are UNAPPLIED; the router
> falls back to env-only config until they exist.

- Spec surface `GatewayProvider` (`src/lib/payments/providers/gateway.ts`):
  `name · isHealthy() · initiatePayment() · verifyPayment() ·
  handleWebhook() · initiateTransfer() · verifyTransfer()` for
  `notchpayGateway` + `mesombGateway`, built on the existing adapters.
- DB routing (`payment_providers`: enabled/priority/health/last_checked/
  failure_count/circuit_state) — migration `20261003` (+`payment_attempts`,
  `gateway_webhook_events`; name avoids the legacy MeSomb-era
  `webhook_events` table, whose global-UNIQUE event_id shape is incompatible).
- Router (`src/lib/payments/router.ts`): ONE internal reference created
  upstream (`/api/payments/initiate`); definite/config failures fall back
  under the same ref; UNKNOWN outcomes (timeout/5xx/network) are verified
  with the first provider before falling back (verified success = no second
  charge). Circuit breaker (`circuit-breaker.ts`): 3 failures/2min → open
  5min → half-open probe; skips recorded as `circuit_open`.
- Every try → `payment_attempts` (fallback reason taxonomy: disabled,
  missing_keys, health_failing, timeout, http_5xx, network_error,
  circuit_open, unknown_outcome_verified).
- Cards/Wallets → Notch hosted checkout (unchanged); XAF minor units;
  multi-currency display conversion unchanged (`converted_minor`).
- Admin: `/api/admin/payments/providers` (GET live health + PATCH
  toggle/reorder, `transactions` permission, audit-logged),
  `/api/admin/payments/attempts` (last 100 + filters); console at
  `/admin/payments/providers`.
- Tests: `tests/payment-fallback.test.ts` (9) — breaker transitions,
  classification, same-ref fallback, verify-before-fallback both ways,
  circuit skip, missing-keys skip.

---

## 22. Canonical people + organizations (Phase 3)

> **Status: POSTGRES UNAPPLIED.** organizations, memberships,
> gency_managers, sub_agents, data_merge_conflicts and the conflict
> backfill DO NOT EXIST in the live database. No merge-conflict reporting is
> possible today; duplicate resolution is still manual. Role isolation currently
> depends on Firestore, not these tables.

- Supabase `profiles` is canonical (UUID PK = auth user id; `firebase_uid`
  maps Firebase). Added: `kyc_status/kyc_tier/country/preferred_currency/
  address`. Role tables hold role-only fields + `profile_id` FK:
  existing `*_profiles` were already clean; new: `agency_managers`,
  `sub_agents`, `station_staff`, `hotel_owners`, `realtors`.
- `organizations` (bus_agency|hotel|realtor_agency|vendor) + `memberships`
  (owner/manager/sub_agent/staff/member); backfilled from `agencies` +
  `hotel_properties` (owner linked via `firebase_uid`; unmatched →
  `data_merge_conflicts`). Views: `v_organization_members`, `v_sub_agents`.
- RLS: service-role full; own-row/member-org reads; `is_admin()` reads all;
  no client writes. Firestore rule (app-level): `users/{uid}` holds person
  fields, role docs hold role-only fields. Migration `20261004`.

## 23. Bus / agency system (Phase 4)

> **Status: CODE live on Firestore, POSTGRES UNAPPLIED.** The ctivity_logs table,
> trip FKs and RLS do not exist. Ticket QR parsing, reconciliation flags and
> cross-agency scope checks work in application code and are unit-tested
> (	ests/bus-tickets.test.ts, 7); the database-level guarantees are not.

- New tables (`20261005`): `buses`, `bus_routes`, `activity_logs`
  (append-only trigger), ticket verify columns (`sub_agent_id`,
  `verified_by/at`, `boarded_at`), no-unverify trigger,
  `v_ticket_reconciliation`, agency-scoped member RLS (via
  memberships→organizations source links) + seller-only ticket reads.
- Endpoints: `validate-ticket` hardened (zod, 60/min/IP, trip-match,
  dual audit); `station-report` cross-agency hole closed (scope+zod+RL);
  `station/book-seat` rate-limited; `services/assign` was UNAUTHENTICATED →
  now dispatch-role + zod + RL; `admin-assign` +zod/RL.
- New: `GET /api/agency/sub-agents` (list+30d sales),
  `GET/PATCH/DELETE /api/agency/sub-agents/[id]` (detail/trips/logs,
  edit, suspend-never-delete),
  `GET /api/agency/reconciliation` (sold vs boarded + wallet/cash split +
  flags), `GET /api/agency/sales-report` (JSON+CSV export).
- Panels: `/agency/reconciliation`, `/agency/reports`,
  `/agency/sub-agents/[id]`; nav entries added.
- Pure helpers + tests: `src/lib/bus/tickets.ts` (QR parse, recon flags,
  seller normalization unifying both ticket write paths),
  `src/lib/bus/agency-scope.ts` (server scope). `tests/bus-tickets.test.ts` (6).
- Ticket sales attribution: `book-trip` writes `subAgentId/subAgentName/
  totalCharge`; `station/book-seat` writes `agentId/amount` (cash) —
  `normalizeTicket` unifies both for reports.

## 24. Hotels / listings (Phase 5)

> **Status: CODE live on Firestore, POSTGRES UNAPPLIED.** Owner/admin RLS and the
> org<->profile backfill do not exist. Ownership checks rely on Firestore
> documents, not the _owner_listings view.

- `20261006`: `organization_id` + `owner_profile_id` on `listings` +
  `hotel_properties` (+backfill, conflict log), owner-update/delete RLS +
  admin-all RLS, `v_owner_listings`. Listing tables never held owner PII.
- KYC before publishing enforced at BOTH gates: submit (`checkPublish`,
  pre-existing) + approval (`review:approve` re-checks `kycTierOf`;
  hotel `mutateProperties` →live re-checks; 422 `KYC_REQUIRED` otherwise).
- `/api/listings/[id]`: owner-enforced CRUD + platform-admin override
  (admin edits apply directly, owner edits re-queue moderation).

## 25. Parcels (Phase 6)

> **Status: CODE live on Firestore, POSTGRES UNAPPLIED.** The state machine, hashed
> OTP, assignment engine and transition guard are real and unit-tested
> (	ests/parcel-flow.test.ts, 6). The parcel_events table, transition
> trigger and RLS do not exist. Agent proximity uses Firestore haversine, not
> PostGIS ST_DWithin.

- `20261007`: status set widened (legacy kept), proof/earnings columns
  (OTP stored HASHED only), `parcel_events` timeline, `parcel_assignments`
  (offered/accepted/declined/expired/reassigned, 5-min TTL), transition-guard
  trigger, RLS.
- Machine (`src/lib/parcels/machine.ts`, tested) mirrors the DB guard.
  OTP (`otp.ts`, tested): 6-digit code, SHA-256 stored, timing-safe verify.
- Endpoints: `POST /api/parcels/[id]/transition` (RBAC: assigned
  agent/sender-cancel/dispatch; OTP+photo on delivered; earnings credit),
  `/assign` (manual or nearest-available auto-suggest),
  `/respond` (accept → assigned+OTP; decline → next-nearest),
  `POST /api/cron/parcel-reassign` (`CRON_SECRET`, 5-min cron in vercel.json).
- Earnings: 85% agent / 15% platform (`AGENT_EARNING_RATE`, documented;
  admin knob reserved for Phase 7 console), wallet credit + transaction
  records on delivery (ledger inputs). `tests/parcel-flow.test.ts` (6).
- Proximity uses Firestore presence (haversine, proven pattern):
  Supabase `live_locations` is Supabase-auth keyed and cannot map Firebase
  agent UIDs — documented limitation, revisit on auth unification.

## 26. Wallets / ledger / withdrawals (Phase 7)

> **Status: ledger NOT live.** The migration below is unapplied and no code
> calls `wallet_transfer()`. Firestore remains the sole balance writer
> (34 files). See §read-first, §31 and `docs/LEDGER-CUTOVER-PLAN.md`.

- `20261008`: `ledger_accounts` (user/agency/platform_revenue/fees/escrow/
  withdrawals_pending/provider_clearing; `balance_minor` cached head +
  `opening_minor` backfilled from legacy wallets), `ledger_entries`
  (append-only trigger + deferred balanced-commit trigger),
  `transfer_idempotency`, `wallet_transfer()` SECURITY DEFINER (ordered
  locks, KYC≥1, per-txn/daily limits via `app_settings`, idempotent,
  auto-provisions accounts, overwrites the NUMERIC mirror from the ledger
  head), `withdrawals` + `withdrawal_events` (+transition guard),
  `flag_ledger_mismatches()` (expected = opening + legs) + RLS
  (own reads + `is_finance_role()` reads).
- Live transfer route hardened: `Idempotency-Key` (in-tx claim + replay),
  transaction PIN (bcrypt, `/api/wallet/pin/setup`), 3-wrong-PIN → 5h IP
  block (`recordIpFailure`), per-txn max + daily cap + velocity
  flag(5/h)/block(10/h), failure log. `src/lib/wallet/{fees,pin}.ts` +
  `tests/wallet-fees.test.ts` (4).
- !! **AUDIT GAP — Postgres ledger is NOT the live transfer path.**
  `POST /api/wallet/transfer` settles entirely in Firestore
  (`wallets` + `transactions` + `platform_fees`, one `runTransaction`) and
  never calls `wallet_transfer()` nor writes `ledger_entries`. Until
  `20261008_ledger_wallets.sql` is applied and the route is switched to the
  RPC, the Firestore documents are the real system of record and
  `ledger_accounts`/`ledger_entries` are unwritten scaffolding. Do not treat
  `flag_ledger_mismatches()` as a meaningful reconciliation yet, and do not
  cut over the route until the migration is applied and the RPC is proven
  against live data.
- Withdrawals (`src/lib/withdrawals/service.ts`): KYC VERIFIED + PIN +
  min/max (1k–500k) + 2% fee; hold on request; <50k auto → Notch
  `POST /transfers` (X-Grant); else `pending_approval`. `completed` ONLY
  after `retrieveTransfer()` (poll endpoint); failures auto-reverse.
  Routes: `POST /api/withdrawals/request`, `GET mine`,
  `GET [id]/verify`, admin queue + `approve/reject/retry` (`payouts`
  permission), `/admin/fintech/withdrawals` console.
- Ledger UI: `GET /api/ledger/history` (own + CSV), `GET /api/admin/ledger`
  (ref search, Supabase→Firestore fallback). Nightly
  `POST /api/cron/ledger-reconcile` (daily 01:00) — done = 0 new flags.

## 27. Chat (Phase 8)

> **Status: CODE live on Firestore, POSTGRES UNAPPLIED.** Conversations, messages,
> receipts and reports exist as Firestore docs with app-level auth. The
> conversations/messages tables, RLS policies and Realtime publication are
> NOT live, so Postgres Realtime does not deliver chat.

- `20261009`: `conversations`, `conversation_members` (mute/block),
  `messages` (soft-delete), `message_receipts`, `conversation_reports`;
  member-only RLS + `is_conversation_member()` + admin reads + report
  filing; `messages`+`conversations` in `supabase_realtime`.
- Routes: `POST/GET /api/chat/conversations` (1:1 dedupe),
  `GET/POST [id]/messages` (30/min send, block-aware, notify fan-out),
  `[id]/read`, `[id]/report(+block)`. Firebase→UUID bridge via
  `profiles.firebase_uid`.
- Delivery: `notifyEvent('message.received')` → inapp + webpush + expo
  (existing senders, token lifecycle, per-user prefs — §19). Realtime:
  Supabase broadcast (PWA) + WS/redis (panels). Device E2E (offline push →
  tap → thread) is owner-run; matrix in final report.

## 28. Status page (Phase 9)

> **Status: live.** Gateway checks now perform real HTTP probes (401 =>
> reachable, 5xx/network/timeout => down) instead of reporting green from env keys
> alone. Verified by 	ests/health-checker.test.ts. Note that checks derived from
> Supabase tables report degraded while section 32's migrations remain unapplied.

- `runFullHealthCheck()` now covers 22 live services: core, database,
  auth, gateway (fallback-aware: open circuit → **degraded + reason**),
  notchpay, mesomb, rides/food/parcel (tables), wallet, ledger (24h flags →
  degraded + count), withdrawals (queue depth), bus, chat, push (channel
  inventory), hotels_listings, whatsapp, kyc, mailgun, maps, s3, firebase.
  Retired-proxy probes (`PAYMENT_API_URL`, `parcel_bookings`,
  `DISPATCH_API_URL`) removed/fixed.
- `/status` sections: Infrastructure, Application, Payments & Money,
  Comms & Marketplace; degraded reasons displayed (not just outages);
  incidents + UptimeRobot endpoints unchanged. Admin status view reads the
  same `/api/status` + `/api/health` sources (no EataPay service remains).

## 29. Endpoint verification table (Phase 10)

Auth: F=Firebase Bearer, A=Admin (permission), C=Cron secret. Tested:
U=unit-tested logic, M=manual verification required (owner).

| Route | Method | Auth | Roles | Validation | Rate limit | Tested |
|---|---|---|---|---|---|---|
| /api/payments/initiate | POST | F | owner of manifest | manual+zod-ish | 10/min | M |
| /api/webhook/notchpay | POST | HMAC | — | signature+reverify | — | M (matrix) |
| /api/webhook/mesomb | POST | HMAC | — | signature+reverify | — | M (matrix) |
| /api/admin/payments/providers | GET/PATCH | A | transactions | zod | 120/min | M |
| /api/admin/payments/attempts | GET | A | transactions | query clamp | 120/min | M |
| /api/agency/validate-ticket | POST | F | agency scope | zod | 60/min | M (E2E scan) |
| /api/agency/create-sub-manager | POST | F | agency mgr/admin | manual | — | M |
| /api/agency/sub-agents | GET | F | agency scope | zod | 60/min | M |
| /api/agency/sub-agents/[id] | GET/PATCH/DELETE | F | agency scope | zod | 60/30/30 | M |
| /api/agency/reconciliation | GET | F | agency scope | zod | 60/min | M |
| /api/agency/sales-report | GET | F | agency scope | zod | 30/min | M |
| /api/agency/station-report | GET | F | agency scope | zod | 60/min | M |
| /api/agency/stations | GET | F | ? | ? | — | M (audit) |
| /api/station/book-seat | POST | F | roles | manual | 60/min | M |
| /api/station/update-ticket | POST | F | roles+owner | manual | — | M (audit) |
| /api/bus/book-trip | POST | F | authed | manual | — | M (audit) |
| /api/bus/manifest | GET | F | ? | ? | — | M (audit) |
| /api/services/assign | POST | F | dispatch/admin | zod | 30/min | M |
| /api/services/admin-assign | POST | A | admin | zod | 30/min | M |
| /api/services/parcel/* | POST | F | authed | manual | — | M (legacy paths) |
| /api/parcels/[id]/transition | POST | F | agent/sender/dispatch | zod | 20/min | M |
| /api/parcels/[id]/assign | POST | F | dispatch/admin | zod | 30/min | M |
| /api/parcels/[id]/respond | POST | F | offered agent | zod | 30/min | M |
| /api/cron/parcel-reassign | POST | C | — | secret | — | M (cron logs) |
| /api/wallet/transfer | POST | F | sender+PIN | zod | 10/min | U helpers + M E2E |
| /api/wallet/pin/setup | POST | F | self | zod | 5/min | M |
| /api/withdrawals/request | POST | F | KYC+PIN | zod | 5/min | M (sandbox) |
| /api/withdrawals/mine | GET | F | self | clamp | 60/min | M |
| /api/withdrawals/[id]/verify | GET | F | owner/admin | — | 20/min | M (sandbox) |
| /api/admin/withdrawals | GET | A | payouts | clamp | 120/min | M |
| /api/admin/withdrawals/[id] | POST | A | payouts | zod | 120/min | M |
| /api/ledger/history | GET | F | self | clamp | 60/min | M |
| /api/admin/ledger | GET | A | transactions | clamp | 120/min | M |
| /api/cron/ledger-reconcile | POST | C | — | secret | — | M (cron logs) |
| /api/listings (GET/POST) | GET/POST | F* | realtor+KYC (POST) | zod | 60/20 | M |
| /api/listings/[id] | GET/PATCH/DELETE/POST | F | owner/admin | zod | 30 (PATCH) | M |
| /api/admin/listings/queue | GET/POST | A | content/moderation | zod | 120/min | M |
| /api/hotel/manage/* | GET/POST | F | manager doc | zod | 30/min | M |
| /api/admin/hotels/* | GET/POST | A | content | zod-ish | 120/min | M |
| /api/chat/conversations | GET/POST | F | profile-linked | zod | 60/20 | M |
| /api/chat/conversations/[id]/messages | GET/POST | F | member | zod | 60/30 | M |
| /api/chat/conversations/[id]/read | POST | F | member | zod | 60/min | M |
| /api/chat/conversations/[id]/report | POST | F | member | zod | 10/min | M |
| /api/notifications/tokens | POST/DELETE | F | self | zod | — | M (pre-existing) |
| /api/v1/restaurants | GET | J | jarvis svc key | query | quota | M (stub→real) |
| /api/v1/restaurants/[id]/menu | GET | J | jarvis svc key | — | quota | M (stub→real) |
| /api/v1/orders | POST | J | jarvis svc key | manual | quota | M (pre-existing) |
| /api/v1/orders/[id]/track | GET | J | owner | — | — | M (stub→real) |
| /api/v1/orders/[id]/cancel | POST | J | owner | — | quota | M (stub→real) |
| /api/v1/parcels/send | POST | J | jarvis svc key | manual | quota | M (pre-existing) |
| /api/v1/parcels/[id]/track | GET | J | sender/agent | — | — | M (stub→real) |
| /api/v1/parcels/[id]/eta | GET | J | sender/agent | — | — | M (stub→real, honest nulls) |
| /api/v1/rides/request | POST | J | jarvis svc key | manual | quota | M (pre-existing) |
| /api/v1/rides/nearby | GET | J | jarvis svc key | zod-ish | — | M (new) |
| /api/v1/rides/[id]/status | GET | J | rider/driver | — | — | M (stub→real) |
| /api/v1/rides/[id]/cancel | POST | J | owner/dispatch | — | quota | M (stub→real) |
| /api/v1/wallet/balance | GET | J | jarvis svc key | query | — | M (pre-existing) |
| /api/v1/wallet/transactions | GET | J | jarvis svc key | query | — | M (stub→real) |
| /api/health (+/*) | GET | — | public | — | — | M (UptimeRobot) |
| /api/status | GET | — | public | — | 30s cache | M |

Pure-logic unit coverage (all passing, `npm run test:unit` **154/154**):
`payment-fallback` (9), `bus-tickets` (7), `parcel-flow` (6),
`wallet-fees` (4), `health-checker` (4), `payment-webhooks` (4),
`firestore-database-id` (6), plus the pre-existing suites.
`npx tsc --noEmit` clean.

Jarvis Python suite: `eatalyft-jarvis/tests/test_skills.py` 8/8 — **must be run
with cwd `eatalyft-jarvis/`** (the tests load skill scripts by relative path, so
running pytest from the repo root fails all 8). `tests/test_webhook.py`
additionally needs `fastapi` installed; it is not in the current environment and
has therefore never been executed here.

## 30. Firestore database identity + rules reality (audited 2026-10-02)

### The database is named `eatalyft`, not `(default)`

```
firebase firestore:databases:list --project=eatalyft237
  projects/eatalyft237/databases/eatalyft   ENTERPRISE   FIRESTORE_NATIVE
```

Location `europe-west4`, created `2025-12-07`. There is **no `(default)`
database**, so every SDK call that omits the database ID silently targets a
non-existent database and fails `NOT_FOUND` — which presents as "empty data",
not as a config error.

Every init site now passes the ID explicitly. Source of truth:
`src/lib/firebase/database-id.ts`.

| Entry point | File |
|---|---|
| Admin singleton (most of `src/`) | `src/lib/firebase-admin.ts` → `getFirestore(app, firestoreDatabaseId())` |
| Legacy admin singleton | `src/ai/firebase.ts` → `getFirestore(app, firestoreDatabaseId())` |
| Browser (App Router) | `src/firebase/index.ts` → `initializeFirestore(app, settings, FIRESTORE_DATABASE_ID)` |
| Browser (lightweight) | `src/lib/firebase/client.ts`, `analytics.ts`, `error-logger.ts` |
| Expo mobile (4 apps) | `mobile/shared/firebase.ts` |
| Realtor app | `apps/eatalyft-realtor/lib/firebase.ts` |
| `firebase.json` deploy target | `"firestore": [{ "database": "eatalyft", ... }]` |

Env: `FIREBASE_DATABASE_ID`, `NEXT_PUBLIC_FIREBASE_DATABASE_ID`,
`EXPO_PUBLIC_FIREBASE_DATABASE_ID` (all default to `eatalyft` in code).
Guarded by `tests/firestore-database-id.test.ts` (6 assertions, static scan of
every `getFirestore()` call in `src`/`mobile`/`apps`).

Note: `src/api/bus/book-trip/route.ts` used to build its **own** app instance
from `FIREBASE_SERVICE_ACCOUNT_KEY`; it now uses the shared singleton so all
writers resolve the same database. `src/api/auth/delete-account/route.ts` now
passes the ID explicitly.

### Security rules: NOT open, NOT expired — ABSENT

Queried the Firebaserules API directly (Firebase CLI has no export command):

```
GET /v1/projects/eatalyft237/rulesets   → 200 {}   ← zero rulesets
GET /v1/projects/eatalyft237/releases   → 200 {}   ← zero releases
GET /v1/projects/eatalyft237/databases/eatalyft/rules → 404
```

**No ruleset has ever been deployed to this project.** The 925-line
`firestore.rules` in this repo has never been live. Practical effect:

- **Client SDK reads/writes are denied** (no ruleset ⇒ default deny). This is
  safe, but it also means every browser/mobile Firestore read fails today.
- **Admin SDK bypasses rules entirely**, so all server-side traffic works.
  That is why the app functions despite having no rules.
- There is no "expired" or "test-mode" rule set to diff against — the honest
  answer is that live rules do not exist.

**Before the first rules deploy**, install a JRE and run
`firebase emulators:start --only firestore` to exercise real client reads
against the candidate rules. The emulator could not be run in this environment
(`java` not installed), so **do not deploy rules unverified**.

## 31. Supabase grant defect (blocks the ledger cutover)

`service_role` cannot read most tables even with a valid service-role key:

```
GET /rest/v1/wallets   → 200   (14 rows)
GET /rest/v1/profiles  → 403   "permission denied for table profiles"
GET /rest/v1/rides     → 403   "permission denied for table rides"
```

Hint returned by Postgres: `GRANT SELECT ON public.profiles TO service_role`.
Almost certainly caused by `002_rls.sql` never being applied.

Affects: `profiles`, `rides`, `food_orders`, `parcels`, `hotel_properties`,
`listings`, `kyc_profiles`, `app_settings`, `role_permissions`, and all
`*_profiles` tables.

Consequence: the ledger cutover cannot read the state it must reconcile
against. Fix the grants before starting `docs/LEDGER-CUTOVER-PLAN.md`.

## 32. Migration state (verified via `supabase migration list --linked`)

Applied: `001`–`004`, `009`, `20260605`, `20260607`, `20260817`, `20260820`,
`20260920`, `20260921`, `20260922`, `20260923`, `20261000`, `20261001`.

**Not applied:** `20261002` (bus agency schema), `20261003`, `20261004`,
`20261005`, `20261006`, `20261007`, `20261008`, `20261009`.

`supabase db push` fails on this layout (`schema_migrations.pkey` duplicate,
version `20260607`) because the directory mixes forward and reverse files with
date-only version names. Apply via the SQL editor in version order, or repair
history deliberately — do not `supabase migration repair` blindly.


---

## 33. Scroll ownership, floating-UI order and a11y (audited 2026-10-11)

An automated accessibility/UX scan of `https://eatalyft.cm` reported 14 CRITICAL
`scroll-locked`, 94 HIGH (`overlapping-fixed-elements`, `a11y:button-name`,
`a11y:color-contrast`). All were reproduced locally against a **production**
build � measured `scrollHeight` values matched the scan to the pixel
(`/contact` 1793px, `/tracking` 2295px, `/services/parcel-service` 3815px) � so
the fixes below are measured, not inferred.

Radix portals are `position: fixed`, so `offsetParent` is always `null`. Checking
`offsetParent === null` to decide whether a dialog is visible gives a false
answer and sends you looking for the wrong root cause. That mistake cost real
time here.

### Scroll ownership: three independent defects, one symptom

All three made the wheel land in a scroller that never grows, while
`window.scrollTo` kept working. Any one of them alone produces the reported
symptom, which is why the count was per-page rather than per-cause.

1. **`<main>` in `src/app/layout.tsx` used `overflow-x-hidden`.** Per CSS
   overflow, a non-visible value on one axis computes `visible` on the other to
   `auto`, so `<main>` silently became its own scroll container. Replaced with
   `overflow-x-clip`, which does **not** promote the other axis � the same
   reasoning `globals.css` already applied to `<html>`.

2. **`body` inherited the same promotion** from `html, body { overflow-x: clip }`
   in the "Horizontal Scroll Prevention" guard. `clip` is now on `<html>` only,
   and `overscroll-behavior` was moved off `<body>` for the same reason.

3. **`PermissionGate` auto-opened an `AlertDialog`** on every first visit to a
   non-`PERMISSION_EXEMPT_PATHS` route. Radix engages `react-remove-scroll` for
   any open dialog, which pins
   `body[data-scroll-locked] { overflow:hidden; position:relative; overscroll-behavior:contain }`
   � the exact trio the scan reported. The prompt is now a non-blocking banner
   in normal flow, so it keeps its intent without hijacking the page. `src/lib/scroll-lock.ts`
   is unchanged and still correct; its lock was never the cause (it sets
   `position: fixed`, not `relative`).

Role panels keep their single inner scroller, declared only as
`[data-scroll-owner="panel"]` in `PanelShell`. Page-level `<main>` elements that
still carry `overflow-x-hidden` are inside those panels and are intentional.

### Floating-UI ordering

One ordered layer replaces ad-hoc bottom offsets:
`bottom nav (z-50) < back-to-top (60) < prompts (90) < modal (100) < toast (110)`.

`.back-to-top` was `z-index: 9995` � outside the scale, so above every modal and
toast � and sat at `bottom: 1rem`, directly on top of the bottom pill nav. It now
uses `calc(var(--bottom-nav-h) + max(1rem, env(safe-area-inset-bottom)))`.

`PromptManager` already queues cookie-consent then install-prompt and offsets
`+4.5rem` above the nav on mobile. The stray second cookie banner
(`src/components/CookieConsent.tsx`, `fixed bottom-0` with no offset) was
unreferenced dead code and was deleted � a duplicate render path with an
unoffset panel is how the overlap recurs.

### Accessibility

- Every icon-only password toggle now carries `aria-label="Show or hide password"`:
  `LoginForm`, `SignupForm`, `SubdomainLogin` (the shell behind `/vendor/login`,
  `/bus`, �), `admin/management/admins`, and the agent/handyman/hotel/nanny/vendor
  signup pages. Verified none remain.
- **Contrast (light theme):** `--el-brand-primary` `#DC2626 -> #C81E1E`
  (4.14:1 -> 4.91:1 on `--el-brand-soft`) and `--el-success` `#15803D -> #166534`
  (4.38:1 -> 6.15:1 on `--el-success-soft`). `--muted-foreground` `45.1% -> 40%`.
  Dark-mode values are unchanged; light-on-dark already cleared AA.
- `text-primary/30` on the oversized service counters failed even the 3:1
  large-text threshold; raised to `/60`.
- ~180 `text-white/40` / `text-white/50` occurrences across the panels sit at
  3.4-4.4:1 on `#111118`. Raised once in `globals.css` (`/40 -> /55`,
  `/50 -> /70`) rather than at ~180 call sites, shifting the alphas so the
  hierarchy survives.
- The dark auth forms hardcoded `text-zinc-500` / `text-gray-500`
  (~4.1:1 on `#111118`); moved to `-400`, ~7.4:1.

### Verification

`npm run build` exit 0, `tsc --noEmit` exit 0, **270/270** unit tests,
`check:links` clean over 856 URLs. Wheel scrolling re-measured on `/`,
`/services/parcel-service`, `/tracking`, `/listings`, `/payments`, `/contact`,
`/privacy` at mobile (390x812) and desktop (1280x900): all 14 combinations now
scroll, previously 0.

`npm run verify:release` covers tsc + check:links + tests + the pre-launch TODO
audit. Note CI (`.github/workflows/check.yml`) still runs only `tsc` and advisory
lint, so these gates remain local until that workflow is updated.

---

## 34. Auth route audit + consolidation map (Task 0, 2026-10-11)

Measured with `Get-ChildItem src/app -Recurse` on this tree, not from memory.
Skill note: the jeffallan/claude-skills pack (Frontend, Backend, Security,
Quality/Testing, DevOps) is vendored in-repo but not invocable in this
environment — only built-in tooling is available. The `hallmark` skill also
failed to load. All findings below are tool-measured.

### 34.1 Auth entry inventory

Every login/signup/forgot-password/dashboard route with a real `page.tsx`:

| Role | login | signup | dashboard | Notes |
|---|---|---|---|---|
| user/customer | `/user/login` | `/user/signup` (Firebase OTP) | `/user/dashboard` | canonical customer |
| (root) | — | `/signup` (WhatsApp OTP, §17) | — | DUPLICATE entry point, see §34.4 conflict |
| admin | `/admin/login` | `/admin/signup` → client `replace(/admin/login)` | `/admin/dashboard` | signup already a stub |
| agency | `/agency/login` | `/agency/signup` (bespoke) | `/agency/dashboard` | |
| agency (stray) | `/agency/signup/login` (bare SubdomainLogin!) | — | — | DELETE, see map |
| station | `/station/login` | `/station/signup` → `replace(/station/login)` | `/station/dashboard` | no self-signup by design |
| vendor | `/vendor/login` | `/vendor/signup` | `/vendor/dashboard` (11 pgs) | |
| shop | `/shop/login` | `/shop/signup` | `/shop/dashboard` (13 pgs) | MERGE into vendor |
| store | `/store/login` | — (none) | — | MERGE into vendor |
| driver | `/driver/login` | `/driver/signup` | `/driver/dashboard` | proposal, keep |
| agent | `/agent/login` | `/agent/signup` | `/agent/dashboard` | |
| creator | `/creator/login` | `/creator/signup` | `/creator/dashboard` (38k chars) | keep; absorb influencer |
| influencer | `/influencer/login` (bare SubdomainLogin) | — | — (none) | MERGE into creator |
| hotel | `/hotel/login` | `/hotel/signup` | `/hotel/dashboard` | proposal re realtor |
| realtor | `/realtor/login` | — | — | proposal re hotel |
| handyman | `/handyman/login` | `/handyman/signup` | `/handyman/dashboard` | |
| nanny | `/nanny/login` | `/nanny/signup` | `/nanny/dashboard` | |
| bus | `/bus/login` → server `redirect(/agency/login)` | — | — | already a stub |
| dispatch | `/dispatch/login` | — | `/dispatch/dashboard` | proposal, keep |
| ledger | `/ledger/login` | — | `/ledger/dashboard` | proposal, keep |
| staff | `/staff/login` | — | — | proposal, keep |
| admin/dispatch | `/admin/dispatch/login` → client replace | `/admin/dispatch/signup` | `/admin/dispatch/dashboard` (340 ln) | consolidate → `/dispatch/*` |
| forgot-password | `/forgot-password` (sole variant) | — | — | |
| verify | `/verify-email` | — | — | |

Bare-`SubdomainLogin` pages (no role prop; role resolved from URL segment at
runtime via `detectCurrentRole()`): `/influencer/login`, `/agency/signup/login`,
`/station/login`. The first two resolve the WRONG context or none — they are
deletion candidates, not patterns to copy.

### 34.2 Consolidation map (old → new → data impact)

| Old route | New route (308) | Data impact |
|---|---|---|
| `/influencer/login` | `/creator/login` | role claim `influencer`→`creator` mapping layer; `creators` collection; `PORTAL_ALLOWED_ROLES.creator` already accepts both |
| `/bus/login` | `/agency/login` | none (already a redirect stub; `bus_operator`→agency login per ROLE_CONFIG) |
| `/shop/login`, `/shop/signup`, `/store/login` | `/vendor/login`, `/vendor/signup` | shop/store/vendor docs → single `vendors` model + `business_type`; delete `/shop/*` (13 pgs), `/store/*` |
| `/admin/signup` | `/admin/login` | none (no self-signup by design; page is already a replace-stub) |
| `/admin/dispatch/login`, `/admin/dispatch/signup`, `/admin/dispatch/dashboard` | `/dispatch/login`, `/dispatch/signup`¹, `/dispatch/dashboard` | none (`dispatch` collection unchanged) |
| `/agency/signup/login` | — (delete, no redirect target is meaningful for a malformed path) | none |
| `/signup` (root, WhatsApp OTP) | `/user/signup` | ⚠️ CONFLICT — see §34.4 |
| `/hotels` | `/hotel` | ⚠️ CONFLICT — see §34.4 |

¹ `/dispatch/signup` does not exist today (ROLE_CONFIG.dispatch.signupPath is
null, dispatch is invite-only). The redirect preserves the URL contract; the
page itself stays absent until dispatch self-signup is approved.

### 34.3 Admin duplicate list (verified by file size + content)

| Keep | Remove / merge | Evidence |
|---|---|---|
| `/admin/migration` (DB Migration Monitor, 296 ln) + `/admin/migrate` (Firebase→Supabase runner, 588 ln) | neither — verified distinct tools, not duplicates | Runner executes migrations; monitor watches status. Task 0 table initially flagged these; corrected on content review. |
| `/admin/settings/modules` | `/admin/modules` (169 ln, redirect already in next.config) | Redirect exists; page deleted in Task 6. |
| `/admin/payments/*` (providers, routing, webhooks, cards) | `/admin/settings/payments` | Check existence; console is canonical per §14 |
| `/admin/system/third-party` vs `/admin/settings/third-party` | one of them | Same integrations surface under two prefixes |
| `/admin/notify/*` (broadcast, settings, sounds, templates) | `/admin/notifications` (347 ln) | One notification center; notify/* becomes its tabs |
| `/admin/management/users` | `/admin/management/customers` | Same entity (users collection); customers becomes a filtered view |
| `/admin/management/dispatch` vs `/admin/dispatch/dashboard` vs `/admin/management/dispatchers` | one dispatch surface | Three dispatch managements |
| `/admin/settings/system` vs `/admin/system/*` | one system surface | Split-brain settings |
| `/admin/management/hotels` vs `/admin/hotels/*` | one | Same split as dispatch |
| `/admin/tracking` | — | Verify vs `/admin/management/trips`; likely a trips view |

Full admin page list (140 entries) was enumerated from `src/app/admin/**/page.tsx`
during this audit; the table above is the dedupe set, not the inventory.

### 34.4 Conflicts — instructed but destructive, NOT implemented without confirmation

**C1. `/signup` (root, WhatsApp OTP) → `/user/signup` (Firebase OTP).**
`/signup` is not a thin duplicate — it is the Phase-4 WhatsApp OTP flow (§17:
Meta Cloud API, Supabase `otp_requests`/`otp_blocks`/`signup_sessions` schema,
admin OTP panel, `tests/otp-core.test.ts`, ~30 `otp_*` i18n keys). `/user/signup`
is a *different* implementation (Firebase phone OTP, details-first). Redirecting
the page orphans the WhatsApp backend while Task 5.6 simultaneously mandates
keeping WhatsApp OTP rules. Recommendation: keep both pages, share the abuse
module (`src/lib/otp/abuse.ts` 3-per-10-min ladder) across both, and revisit
after Task 5. The WhatsApp API/admin/tests are preserved untouched either way.

**C2. `/hotels` → `/hotel`.** `/hotels` is the *customer* booking search
(`HotelSearch`, linked from `public-nav.tsx:50`, sitemap, robots,
services-config appRoute, `modules-config`, `public-routes`). `/hotel/*` is the
*partner* panel (property registration; `PANEL_ACCESS['/hotel'] = ['hotel']`,
customers get 403). A 308 would send every customer to a partner login — 7
wired references break, including nav and SEO. Recommendation: keep both (they
serve different roles, like `/shop` vs `/store` did *not* — those served the same
role and correctly merge). Awaiting decision; everything else in addendum (b)
proceeds.

### 34.5 Open proposals (no deletion until approved)

- **driver/dispatch/ledger/staff:** driver model inactive. Proposal: staff +
  ledger + dispatch become invite-only internal roles under `/staff` issuance;
  driver panel hidden behind the modules toggle; routes keep working.
- **hotel/realtor:** keep separate. Hotel = hospitality ops (rooms, bookings,
  payouts); realtor = listings/inquiries/viewings. Different collections
  (`hotels` vs `realtors`), different dashboards, no shared pages found.
- **Gift cards:** no `src/app/api/admin/gift-cards` and no admin gift-cards page
  exist — only `src/lib/catalog/gift-cards-data.ts` demo data consumed by
  `/gift-cards` (`GiftCardsCatalog`) and the homepage carousel. Task 3 builds
  the admin API + panel + public read endpoint; the static catalog becomes the
  seed/fallback.

---

## 35. Role consolidation + public routes + gift cards (Tasks 1-7, 2026-10-11)

### Removed / merged
- `/influencer/login` → 308 `/creator/login`; tree deleted.
  `canonicalRole('influencer') === 'creator'` already held, so existing
  influencer sessions keep working with zero data migration.
- `/bus/login` (was already a redirect stub) → 308 `/agency/login`.
- `/shop/*` (13 pages) + `/store/login` → 308s to `/vendor/*` equivalents;
  trees deleted. `canonicalRole` maps `shop`/`store` → `vendor` (added `store`);
  `role-routes.ts` + `api-client.ts` login resolvers updated.
- `/admin/signup` (client replace-stub) → 308 `/admin/login`; page deleted.
  Admin stays login-only (`allowSelfSignup: false`).
- `/admin/dispatch/{login,signup,dashboard}` → 308s to `/dispatch/*`; deleted.
- `/agency/signup/login` (bare SubdomainLogin, malformed path) deleted.
- `/tracking` (never existed) → 308 `/track`.
- `/admin/modules` page deleted (next.config 308 to `/admin/settings/modules`
  already existed). `/admin/migrate` vs `/admin/migration` verified DISTINCT
  (runner vs monitor) — kept both, Task 0 table corrected.
- Shop discovery UI removed with its destinations: `PopularShops` usage +
  component, `supermarkets-nearby.tsx`, service-grid shopping card,
  welcome-hero Shop entry, footer/marketing Agent-shopping links, dead
  `footer.tsx`. Stale `/services/<slug>` short links in footers pointed at
  `-service` canonicals.

### Deliberately kept (conflicts resolved with evidence)
- **`/signup` (root WhatsApp OTP) KEPT.** Redirecting to `/user/signup`
  (Firebase OTP) would orphan the Phase-4 backend (§17) while Task 5 mandates
  its rules. Both pages stay; both share the abuse module.
- **`/hotels` (customer search) KEPT.** `/hotel/*` is the partner panel
  (customers get 403); a 308 would break 7 wired refs (nav, sitemap, robots,
  services-config).
- **`/services/ride` + `/services/rentals` KEPT** per addendum (c)/(d).

### Vendor model
- `VENDOR_BUSINESS_TYPES` in `role-config.ts` (restaurant, ecommerce,
  pharmacy, grocery, hardware) drives `/vendor/signup`; `canonicalBusinessType()`
  normalizes legacy values. API already persisted `business_type`; dashboard
  shows a type badge + type-adapted management card.
- `scripts/migrate-vendor-roles.ts` (`--dry-run`, idempotent, never deletes)
  copies `shops`/`stores` → `vendors`.

### Public routes (Task 2)
- `/gift-cards` + `/esim` protected → public (subdomains, panel-access,
  public-routes, services-config `hasAppRoute: false`, middleware passthrough,
  both route tests updated). Stale third role map fixed (`lib/auth/config.ts`,
  `useLogin` fallback). No middleware/client loop beyond that found.

### Gift cards (Task 3)
- New: `GET/PATCH/DELETE /api/admin/gift-cards` (admin-gated, soft-delete),
  public `GET /api/gift-cards` (active-only allowlist, static fallback,
  `revalidate: 300`), `useGiftCards()` hook, `/admin/content/gift-cards` page +
  sidebar entry (promotions entry now Promos-only).

### Agency portal (Task 4)
- `SubdomainLogin` takes explicit `roleKey`/`title`/`subtitle`/`heroImage`
  (no flash-of-customer-copy); `/agency/login` passes spec copy + hero.
  `RoleAuthShell` gained an optional `heroImage` slot. Agency signup copy
  updated (bespoke fleet/city fields kept). Login posts to `/api/auth/session`
  with the agency-only role gate — there is no separate agency endpoint by
  design (§1: one session minter).

### Verification (Task 7)
- `tsc` 0, `next build` 0, **271/271** tests, `check:links` 0/831.
- Logged-out: 7 public routes → 200; `/bus`→`/agency/login`,
  `/parcel`+`/food`→`/user/login`, dashboards→role logins (307+`?redirect=`).
- 11 removed URLs → correct 308s. Unknown routes → 404 (`/services/*` via
  `dynamicParams=false` + static params; in-page `notFound()` alone committed
  200 after streaming, and `force-dynamic` overrode the router guard).
- `scan.mjs` SEEDS updated; `/_vercel/insights` console noise ignored locally.

---

## 36. Single policy, unified shells, premium user dashboard (2026-10-11)

### Skill files applied (per task)
Task map is `SKILLS.md`; the jeffallan clone step was skipped deliberately �
`.agents/skills/` already pins the identical commits (`1be15d8`), so cloning
duplicates 67 files for no benefit. Local `SKILL.md` copies were followed:
- �1 (OTP/auth): `secure-code-guardian` (generic errors, rate limits, HS256
  explicit, httpOnly cookies) + `security-reviewer` checkpoints.
- �1��2 (middleware/redirects): `nextjs-developer` (App Router, middleware,
  generateMetadata, `next build` validation).
- �3��4 (shells/components): `react-expert` (RSC boundaries, tsc-clean loop).
- �5 (role-walk, matrix tests): `test-master` (specific assertions, happy +
  edge paths, no live backends in unit tests).
- �6 (CI): `devops-engineer` (blocking vs advisory gates, manual workflow for
  staging, rollback/approval discipline).
- Throughout + �7: `debugging-wizard` + `code-reviewer` patterns.
- `frontend-design`, `web-design-guidelines`, `webapp-testing`,
  `playwright-expert` remain for the visual/axe/Lighthouse pass (�5.2�5.4),
  which needs a kit-installed browser run documented below.

### Decisions applied (�1)
- **WhatsApp OTP wins for `/user/signup`.** `/user/signup` now renders the
  shared `WhatsAppSignupFlow` (extracted from `/signup/page.tsx`, zero copies);
  `tests/signup-parity.test.ts` proves stage order, token gating, 3-per-10-min
  cap and API contract; `/signup` 308s to `/user/signup`; `UserOtpSignupForm`
  deleted (only consumer was the old page).
- **`/hotel` vs `/hotels` kept separate** (earlier redirect was a mistake).
  Signed-in non-partners on `/hotel/*` now 307 to `/hotels` via a
  `redirectInsteadOfForbidden` rule in the policy (middleware + `useRequireRole`
  agree); nav reads "Book hotels" vs partner portal.

### Single policy module (�2)
`src/lib/route-policy.ts` is the only implementation: public whitelist,
protected prefixes, `classifyRoute`, `PANEL_ACCESS` + `evaluateAccess` (+ the
`/hotel`?`/hotels` friendly redirect), canonical role?login/dashboard from
`ROLE_CONFIG`, `LOGIN_ALLOWED_ROLES`, open-redirect sanitizer.
`subdomains.ts`, `public-routes.ts`, `panel-access.ts`, `role-routes.ts`,
`auth/config.ts` are re-exports; `auth/roles.ts` maps fixed in place (it also
owns signup-form metadata). Consumers migrated: middleware, both client
guards, `useLogin`/`useSignup`, app-entry, unauthorized, AppInitializer,
sitemap, all route tests. `tests/route-matrix.test.ts` covers every role �
route group � session state plus a next.config cycle detector and a
login-never-protected loop guard � which immediately caught a real
`/admin/login` self-loop via `requiresAuth` (fixed with `isAuthPage`).

### Redirect table (complete)
Middleware (role logins with `?redirect=`/`?next=`), `next.config.js` 308/307s
(consolidation + legacy services + policy placeholders), server `redirect()`
(only where a page still exists to host it � none for deleted routes),
client `router.replace` (guards, post-login). No route redirects to a route
that redirects back (matrix test enforces); max one hop (loop detector
enforces; the `/shop/:path*` catch-all was reordered behind specifics after
the test flagged shadowing).

### Design system + shells (�3��4)
- Tokens: brand stays readable in both modes (light `--el-brand-primary`
  `#C81E1E`, dark `--primary` darkened for white-text AA � both documented
  deviations from flat `#DC2626`, required by the �5 contrast gate).
- `PanelShell` is the ops shell (now incl. realtor via new `realtorPanel`;
  agent/driver stay bespoke per RTDB presence, documented). Customer keeps
  premium `DashboardShell`. Shared `src/components/kit.tsx`
  (PageHeader/StatCard/EmptyState/DataTable/card-list/SkeletonList); ui/
  primitives cover modal/drawer/toast/badge/tabs.
- User dashboard: spec tabs (Home/Wallet/Services/Activity/Profile),
  live KYC banner (mirrored `users/{uid}.kycStatus`), policy-driven role
  routing (deleted hardcoded map + dead `/login` fallback).

### Gates (�5��6)
- `scripts/role-walk.mjs`: 176 logged-out checks (auth entries render, single
 -hop dashboard gates, back/forward/reload, single nav/header, labelled icon
  buttons). 175/176 clean; the one failure was server-load RSC prefetch noise,
  clean in isolation.
- Axe (7 pages � light/dark): remaining `color-contrast` fixed at token and
  component level (footer copy, admin note, carousel badge, dark primary,
  service CTA). Zero critical/serious pending re-scan on a fresh build.
- Lighthouse 90+ NOT run (package not installed; manual step below).
- `tsc` 0, **289/289** tests, `check:links` 0, `next build` 0.
- CI (`check.yml`): tsc + tests + build + check:links blocking on PRs and
  main; lint stays advisory (no in-tree config; tracked follow-up). Manual
  `role-walk.yml` for staging with encrypted test-account secrets.
- Re-run: `npm run verify:release`; role-walk needs a prod-build server on
  :5000 (`npm run build`, `NODE_ENV=production node server/dev-server.js`,
  then `node scripts/role-walk.mjs`). Migration script: dry-run only, never
  on production here.


## Production stability pass (TooltipProvider crash, notifications 500, PWA prompt, navigation, single shell)

### 1A — Tooltip crash (`Tooltip must be used within TooltipProvider`)
- Root `src/app/layout.tsx` wraps the entire client tree in exactly one
  `<TooltipProvider>` (above every layout, shell, modal, portal and the PWA UI).
- `@/components/ui/tooltip` now exports `SafeTooltip`: it reads a nesting context
  (`createContext(false)`); when no ancestor provider exists it renders its own
  `<TooltipProviderContext.Provider value={true}><TooltipProvider>{content}</TooltipProvider></TooltipProviderContext.Provider>`,
  so a missing provider can never crash a subtree again.
- `tests/tooltip-provider.test.ts` guards both defences: it asserts the root
  layout mounts one provider around `{children}`, and fails the build if any file
  outside the allowlist (`ui/tooltip.tsx`, `ui/sidebar.tsx`) imports `Tooltip`/
  `TooltipProvider` from `@/components/ui/tooltip` or `@radix-ui/react-tooltip`.

### 1B — `GET /api/notifications` never 500s
- Route (`src/app/api/notifications/route.ts`): `withAuth` returns **401 JSON**
  when unauthenticated (never throws). `limit` is validated/bounded. Every
  Firestore query (GET list, PATCH mark-all-read) is wrapped in try/catch; a query
  or index error returns a safe empty 200 for reads and a non-500 for writes, with
  structured server-side logging (no stack traces or secrets sent to the client).
- Client (`src/hooks/useNotifyCenter.ts`): failures never throw or hit an error
  boundary; polling uses a ref-tracked timer that **stops on 401 (unauthenticated)
  and when the tab is hidden** (`visibilitychange`), and no longer re-arms after a
  401, so an unauthenticated tab cannot hammer the endpoint. Realtime broadcast
  still triggers on-demand refreshes.

### 1C — PWA install prompt
- One install manager already exists and is preserved: `PromptManager`
  (`src/components/prompts/PromptManager.tsx`) queues cookie → install → notify →
  location so prompts never overlap; `InstallPrompt` captures
  `beforeinstallprompt`, calls `event.prompt()` on tap and handles `userChoice`,
  clears the stored event after use, hides in standalone/`appinstalled`, and shows
  a guided "Add to Home Screen" sheet on iOS Safari (no install event there).
  `usePWAInstall` backs the inline `PWAInstallButton`/`PWAInstallCard` on profile
  pages. Dismissal cooldowns live in `src/lib/prompts/manager.ts`.

### 1D — Reliable navigation / error boundaries
- New shared boundary body `src/components/error/route-error.tsx`: a friendly
  message, a **Retry** button (`reset()` + `router.refresh()`), and a link back to
  the role dashboard. Boundaries are **keyed by pathname** so they reset
  automatically on route change — back/forward never shows a stale error.
- `ChunkLoadError` / failed dynamic import: reloads once (guarded by
  `sessionStorage` to avoid loops), then shows the friendly error.
- `error.tsx` added at the root and in every ops-panel role segment
  (admin, vendor, hotel, agency, station, dispatch, ledger, creator, handyman,
  nanny, realtor, driver, agent) as thin wrappers over the shared body; admin
  additionally reports to Sentry. `global-error.tsx` mirrors the chunk-reload
  behaviour. Guards never throw during render (skeleton while loading; redirects
  happen in middleware/effects), so back/forward cannot land in a redirect loop.

### 2 — One shell, no double panels
- Every ops panel renders chrome through a single `PanelShell` mounted only in the
  role segment layout; pages render content only. Sidebar groups/items come from
  `src/components/shell/panel-config.ts` (one `PanelConfig` per role) so every
  panel shares the same look/behaviour. The shell uses route groups so the
  marketing navbar/footer never render on authenticated routes, and the shell never
  renders on public pages. Customer keeps its premium `DashboardShell`. No second
  sidebar/header/toolbar is rendered on any role dashboard.

### 3 — Role walk harness
- `scripts/role-walk.mjs` (Playwright) walks each role at 360/768/1280px: renders
  login/signup (no console errors, no overflow), logs in through the UI, asserts the
  landing page is the role dashboard, then visits every shell link (skipping
  destructive/financial actions). It records console/`pageerror`, failed requests,
  `/api/*` 4xx/5xx, error-boundary text, blank pages, horizontal overflow, sub-44px
  tap targets, axe violations (contrast/names/labels) and double-panel detection
  (more than one visible primary nav/aside or header). It then runs back → forward →
  reload, a session-survives-reload check, and a cross-role RBAC probe. Output:
  `role-walk-report/` with `report.html`, `report.json`, screenshots and
  `fix-prompt.md`. Credentials come from gitignored `.env.test`
  (`ROLE_<ROLE>_EMAIL`/`ROLE_<ROLE>_PASSWORD`); roles without credentials are listed
  as "not tested". Never committed; `role-walk-report/` is gitignored.
- Offline probe (no server on :5000) confirms the harness runs end-to-end and
  discovers all roles; the only HIGH findings there are connection-refused, which
  resolve once a built server is up.

### Gates
- `npx tsc --noEmit` 0 errors; unit suite **289/289 pass**; `check:links` 0 broken
  (a pre-existing dead `/signup` link on the realtor landing page was repointed to
  the invite-only-appropriate target).
- Re-run the walk: `npm run build`, then
  `NODE_ENV=production node server/dev-server.js`, then
  `node scripts/role-walk.mjs` (add `--no-axe` to skip accessibility scans).

## 37. Bus domain ER (verified-live vs file-only) + trip manifests

> **Assumption (configurable, one place):** sub-agents see the full passenger
> list for boarding but amounts/payment methods ONLY for tickets they sold —
> enforced in `src/lib/manifests/policy.ts` (`SUBAGENT_SEES_OWN_AMOUNTS_ONLY = true`).
> Flip it there if the business changes its mind.

### Firestore (LIVE — system of record for bus ops)
- `trips/{tripId}`: agencyId, origin, destination, departureAt, busNumber,
  busClass, totalSeats, bookedSeats[], pendingSeats[], occupancy, price,
  status (scheduled|boarding|in_progress|completed|cancelled). Read by
  agency dashboard/fleet/trips/stations pages and `POST /api/bus/book-trip`.
- `bus/{ticketId}`: tripId, agencyId, agencyName, userId, bookedBy,
  bookedByRole, subAgentId|null, subAgentName|null, customerName,
  customerPhone, from, to, seatNumber, price, basePrice, bookingFee/fee,
  totalCharge, commission snapshots, departureDate/departureAt, busNumber,
  busClass, stationId/stationName/stationLocation, status='booked',
  paymentStatus (paid|pending; wallet bookings are paid at write),
  paymentMethod, checkedIn, ticketCode, createdAt. Written by
  `POST /api/bus/book-trip` inside a Firestore transaction.
- `agencies/{agencyId}`: name/businessName, managerId, stations subcollection
  `agencies/{agencyId}/stations/{stationId}` (name, location, phoneNumber).
- `fleet/{agencyId}`: hub counters bus75/bus65/bus50/bus30/bus18;
  `fleet/{agencyId}/assets/{assetId}` individual vehicles.
- Membership/roles: `agency_managers/{uid}`, `sub_agents/{uid}`
  (managedAgencyId, stationName), `users/{uid}` (role), `admins/{uid}`
  (role, permissions). Firestore rules helpers: `isAgencyOwner`,
  `isSubAgentOf`, `isAgencyStaff` (`firestore.rules`).
- Legacy `busBookings` collection read by the notifications hook only.

### Postgres (FILES ONLY — `20261002`/`20261005` never applied; production has
### no `bus_trips` table. Staging/local only until approved.)
- `agencies`, `bus_branches`, `bus_trips` (+branch columns), `bus_tickets`
  (+sub_agent/verify columns), `bus_bookings`, `buses` (UNIQUE agency+plate),
  `bus_routes` (UNIQUE agency+origin+destination), `activity_logs`
  (append-only triggers), view `v_ticket_reconciliation`.
- RLS: service_role-only on all five 20261002 tables; member-read SELECT for
  authenticated on buses/routes/trips/tickets/activity + seller-read own
  tickets (`20261005`). No anon/public policies anywhere.
- NEW (RUN C, staging only): `bus_manifests`, `bus_manifest_items`,
  `bus_manifest_downloads` (+ private `trip-manifests` storage bucket),
  service-role writes only, SELECT via SECURITY DEFINER helpers —
  see `supabase/migrations/202610XX_bus_manifests.sql`.
- Feature flag `BUS_MANIFESTS_ENABLED` (env, default off; off in production
  until approved) gates the manifest API + UI.
- Delivered (RUN C, branch `run-c`, NOT pushed, staging only):
  - Single server Firestore accessor (`getAdminFirestore`; `src/ai`
    delegates), cold-start log (project + database + SDK, no secrets),
    production throws loudly on a non-`(default)` database id;
    `/api/health/database` pings Firestore (`ok`/`not_found`/`error` + db id).
  - Notifications GET failure log throttled to 1/min/instance, still
    200 + `degraded: true`.
  - `users/{userId}` rules: non-admins can no longer add/change `role`
    (owner photo edits unaffected).
  - KYC: structured PII-free logs + reference ids on status/start/webhook;
    store outage is 503 `KYC_STORE_UNAVAILABLE` / gate `KYC_UNAVAILABLE`
    (never a silent lockout); Didit v3 confirmed against
    docs.didit.me (recursive canonical JSON, 403 treated as unauthorized);
    `publicStatus` added alongside internal `status` (verify page unchanged).
  - Manifest API (`GET|POST /api/bus/trips/[tripId]/manifest`,
    `GET /api/bus/manifests` list, `GET /api/bus/manifests/[id]/pdf`
    120s signed URL + audit row), public `/verify/manifest/[id]`
    (totals only), `/agency/manifests` + `/station/manifests` on the
    shared kit, panel-config + prefix route-policy entries.
  - PDF: pdf-lib + Helvetica(/Bold) — WinAnsi covers French accents;
    Poppins has no embeddable TTF in-repo so brand travels via #DC2626 +
    layout (documented deviation).
  - Retention default 12 months is a knob, NOT yet implemented — confirm
    before building purge.

## 38. Premium user dashboard (branch `feat/premium-dashboard`, NOT pushed)

- **Assets** (`public/dashboard-assets/`, from `eatalyft-dashboard-assets.zip`
  per `ASSETS.md`): illustrations/promo/wallet/header/empty-states used as
  `<img>`/background (never inlined — shared gradient ids would collide);
  icons inlined as components. Previews excluded from the repo.
- **Dock** (`src/components/dock/`): pack `dock-path.ts` verbatim,
  `FloatingDock.tsx` adapted (`next/link`, `router.push`, pathname active
  key, pack outline/duotone icons, wallet inactive tint, RTL mirror);
  `bottom-nav.tsx` renders it below 768px with the five IA destinations
  (Home `/user/dashboard`, Services `/user/services`, Wallet
  `/profile/wallet`, Activity `/activity`, Profile `/profile`). Tablet
  768–1023 keeps the legacy pill (rail is a follow-up); desktop keeps
  `DashboardShell` (no second shell). `PaymentSheet` sets
  `body[data-sheet-open]` so the dock hides under sheets/keyboard.
- **Tokens** merged into `globals.css` (`--ey-*`, light + dark). Deliberate
  deviation: the pack's global `:focus-visible` rule was NOT merged — the
  existing designed focus ring stays canonical.
- **Dashboard** (`/user/dashboard` rebuilt): greeting on skyline art (real
  first name + real KYC chip, never sample tiers), wallet art card (whole
  XAF via `lib/money`, remembered eye + XAF/USD display chip fed by live
  FX rates, first-load count-up, last-tx line, KYC hint, skeleton/error/
  offline states — balances never cached), feed promos (`PromoFeedCarousel`
  → `GET /api/promotions/feed`, hides when empty; beacons for
  impressions/clicks, no PII), services from `SERVICES` with pack art,
  `LiveActivity` from the shared mapper, `StatTiles` from loaded data only
  (trend only with last-month data). New `/user/services` hub (active +
  coming_soon). Shared `src/lib/activity.ts` (mapping, masking, relative
  time) backs the dashboard and `/activity`.
- **Feed API** (`/api/promotions/feed`, authed, private ~5min): active
  non-expired non-exhausted `promo_codes` mapped to pack art + deep links;
  `promo_ads` passthrough when the collection exists (no Ads admin UI yet —
  follow-up). `POST /api/promotions/track`: counters only.
- **Deviations logged**: pack `focus-visible` (above); dock spring values
  kept from the reference (380/32/0.9); no Poppins embed needed (already
  the app font).
- **Follow-up Part 1 (same branch, unpushed)**: tablet rail + dark desktop
  sidebar as user-role variants inside `DashboardShell` (no second shell;
  support card from `/api/app-config`, other roles untouched); `/activity`
  rebuilt as Transactions|Bookings|Notifications tabs, `/profile/history`
  is a single-hop redirect; feed is default-deny (`showInFeed`, audience,
  referral exclusion, allowlisted fields) with hardened tracking (dedupe
  per user/item/day, increments only); admin Ads tab + promo audience
  controls; `body[data-sheet-open]` moved to a shared ref-counted lock in
  dialog/sheet primitives + PaymentSheet; 10 dead dashboard widgets removed;
  auth contrast fixed at token level (buttons #DC2626, muted zinc-400,
  opacity-60 removed); review shots in `docs/dashboard-redesign/`.

## 39. RUN C addendum (branch `run-c`, NOT pushed, staging only)

- **Dialog scroll**: `DialogContent overflow-hidden` with no max-height trapped
  tall forms (fleet edit + 6 more). All scroll now
  (`max-h-[90dvh] overflow-y-auto`, sticky headers kept).
- **D1 grants**: `getAdminClient()` reads `SUPABASE_URL` +
  `SUPABASE_SERVICE_ROLE_KEY` (NOT the anon pair); a non-service key explains
  table-wide `permission denied`. `scripts/supabase-whoami.mjs` confirms the
  key role locally (never prints the key). `supabase/tests/grants_audit.sql`
  lists per-table grants + default privileges + the historical symptom set.
  Fix: `20261012_service_role_grants.sql` (+ reverse) — service_role only,
  staging first, production on approval.
- **D2**: `20261002` rewritten in dependency order (was scrambled, never
  applied). `scripts/migration-order-check.mjs` proves order for 20261002 /
  20261005 / 20261009 / 20261011 (+ reverses, + 20261012). Live throwaway-DB
  proof still needs a Docker daemon (absent here) — run on staging tooling.
  20261005/20261009 have no ordering defects.
- **D3 operators** (`src/lib/phone-operators.ts`, table-driven, tested):
  MTN 650–654/67x/680–683; Orange 64x/655–659/686–689/69x (ITU/ART PNN +
  numlookupapi 2026-10 + Notch sandbox prefixes). 68x/66x/24/62/unknown →
  null (override stays open, provider authoritative). PaymentSheet uses it.
- **D4 Redis**: code connects with TLS when `REDIS_TLS=true` or `rediss://`
  — dashboard Security section still needs a human check. Payloads by family
  in the subagent audit; `safeSetJSON` now REJECTS TTL-less writes except
  `:cod:*` + `:geo:index` (settled/TTL-covered by owner), tested
  (`tests/redis-ttl.test.ts`). OTP/session/cart/geo stay in Redis pending
  your TLS verdict — TTL-bounded, moving stores is a separate migration.
- **D5**: `FIREBASE_DATABASE_ID` semantics — unset/blank → `(default)`;
  anything else is used VERBATIM as the database id. Boot logs a loud
  mismatch (stderr + Sentry, non-fatal by house rule); first server
  Firestore call throws FATAL in production.
- **D6**: `/api/payments/quote` authenticated + rate-limited (30/min);
  initiate recomputes fee/total server-side (never body/quote values);
  pending-resume localStorage holds `{ref, paymentRequestId, ts}` only and
  is cleared on logout. Authenticated sandbox e2e needs seeded accounts —
  not done here.
- **D7 release discipline** (process, adopted): gates → preview → smoke
  checklist (login, wallet, sheet-open-cancel, notifications, /api/health,
  KYC status, bus page, service page, logout) → ask before any push; after
  a push, report deployment id + first 15 min of error logs.

## 40. Bus trip manifest finish (branch `feat/bus-trip-manifests`, NOT pushed)

Extends the RUN C manifest feature (§37) — no second copy; no payment,
ticket-purchase or money code touched. No SQL applied anywhere.

- **ITEM 0 — real schema + read-only check.** ER in §37 is confirmed against
  `20261002_bus_agency_schema.sql` (single txn, `BEGIN` L38 → `COMMIT` L283),
  `20261005_bus_operations.sql` (`BEGIN` L9 → `COMMIT` L228) and
  `20261011_bus_manifests.sql` (no explicit txn). The COMMIT-before-DDL defect
  that `20261002` once had was already fixed by the D2 rewrite (§39) — current
  `20261002` has no stray COMMIT; `20261005` has no ordering defect.
  `supabase/checks/20261018_bus_tables_readonly.sql` is a **read-only** script
  (catalog SELECTs only) to confirm tables/columns/RLS/grants/service-role
  before applying anything; run it in the Supabase SQL editor.
- **ITEM 2 — agency logo.** `POST /api/agency/logo` (manager-only; admin
  bypass): magic-byte validation (PNG/JPEG only, SVG rejected, ≤1 MB —
  `src/lib/manifests/logo.ts`, unit-tested), re-encoded with `sharp` to a
  bounded 512px PNG, stored in the public `agency-logos` bucket, and
  Firestore `agencies/{id}.logoUrl` updated (single source of truth). PDF
  header embeds the logo (`ManifestPdfInput.agencyLogo`) with an initials
  badge fallback; print/on-screen header shows logo + agency name + Eatalyft.
  Bucket SQL is `20261018_agency_logos.sql` (+ reverse) — staging only.
  The profile editor's logo upload now prefers this route (legacy S3 remains a
  fallback).
- **ITEM 1/7 — print view.** `ManifestsPage` has a Print action
  (`window.print()`); `print:` styles hide chrome and render a print-only
  header (logo/badge + agency name left, Eatalyft right); A4-safe.
- **ITEM 4 — RLS suite.** `supabase/tests/bus_manifests_rls.sql` rewritten to
  the full actor matrix (anon / customer-no-membership / sub-agent A / manager
  A / manager B / admin) + downloads server-only + authenticated-write denial.
  (Fixed a pre-existing contradiction where the "customer" seed was also a
  member of agency A.)
- **ITEM 5 — Firestore rules.** No manifest data lives in Firestore — manifest
  snapshots are Supabase-only, so any `bus_manifests`/`manifests` path is
  default-denied. Membership collections: `agencies` (managerId) and
  `sub_agents` (managedAgencyId); role comes from the token claim
  `request.auth.token.role`. New **emulator-based** suite
  `tests/rules/firestore.rules.test.ts` (via `@firebase/rules-unit-testing`,
  `npm run test:rules`, firebase.json `emulators.firestore` :8080) proves
  manifest paths are denied, `bus` tickets are never world-readable, a user
  cannot grant themselves a `role`, agency A cannot read agency B's sub-agent
  membership, and public `trips` browse still works. **Security fix:** the
  `sub_agents` update rule allowed the owner to change `managedAgencyId`
  (self-service agency switch = privilege escalation); it now forbids
  `managedAgencyId`/`agencyId`/`role`/`uid` changes by the owner while leaving
  benign edits intact. Static assertions in
  `tests/firestore-membership-rules.test.ts` remain. (Emulator not runnable in
  this sandbox — no Java; run in CI.)
- **ITEM 6 — API hardening.** Manifest routes: `maxDuration` (60s generate,
  30s pdf/logo), path/query id validation (`src/lib/manifests/validate.ts`,
  400 on malformed ids) — no `url.parse` anywhere.
- **ITEM 9 — staged rollout.** `BUS_MANIFESTS_AGENCY_IDS` (env, comma-separated
  agency ids; empty = off for everyone, `*` = all) gates manifests per agency
  (`manifestsAllowedForAgency`, checked after the trip's agencyId is resolved).
  `BUS_MANIFESTS_ENABLED=true` remains a master override (default OFF).
  **Production runs with `BUS_MANIFESTS_AGENCY_IDS=*`** — every agency, no
  per-agency staging. Set it in both the Production and Preview scopes and
  redeploy (the value is read per request, but a change needs a new deploy).
  Narrow it to a list only for a deliberate, temporary single-agency test.
  Persistence is Firestore (see §43), so there is no SQL/RLS rollout; the
  Supabase manifest migrations and RLS tests are retained but no longer required
  for generation. **Rollback:** set `BUS_MANIFESTS_ENABLED=false` or narrow the
  allowlist and redeploy; data already written stays in Firestore.
- **ITEM 7/2 — Poppins embedded.** The PDF now embeds Poppins (`@pdf-lib/fontkit`
  reading `src/app/fonts/poppins/Poppins-{400,700}.woff`), wrapping every
  `drawText` in the brand font; it falls back to Helvetica/Helvetica-Bold only
  if the font files are missing. `next.config.js`
  `outputFileTracingIncludes['/api/bus/manifests/[manifestId]/pdf']` ships the
  WOFFs to the serverless function. `tests/bus-manifest-pdf.test.ts` decodes
  the subset fonts through their ToUnicode CMaps (per font family) and asserts
  `/BaseFont /Poppins` is present, so the content assertions keep working.
- **ITEM 8 — Saved tab + date chips.** `ManifestsPage` gained a
  `Trips | Saved` tab bar; the Saved tab lists recent agency manifests via
  `GET /api/bus/manifests?agency=1&agencyId=…` (the id is verified against live
  membership server-side, never trusted). Quick **Yesterday / Today / Tomorrow
  / All** date chips were added next to the existing search/status/date range.
- **ITEM 10 — tests.** `tests/manifests-logo.test.ts` (validation, initials,
  allowlist, id validation), `tests/bus-manifest-pdf.test.ts` (Poppins +
  ToUnicode decode), `tests/ticket-email.test.ts` (renderer + the new reminder
  window / lifecycle triggers), emulator rules suite, static rules test.
- **ITEM 0.2 — clean-DB test.** `supabase/checks/clean_db_test.sh` boots a
  throwaway `postgres:16`, bootstraps the Supabase primitives the bus
  migrations reference (roles, `auth.uid()`, `storage.*`), then applies
  `20261002 → 20261005 → 20261011 → 20261018` with `ON_ERROR_STOP=1`.
  `scripts/migration-order-check.mjs` now treats `storage`/`auth` as installed
  schemas (it previously mis-flagged `storage.objects`), and reports OK for all
  four bus migrations. **Not run here** — the Docker daemon was unreachable in
  this environment.
- **Not done / deviation:** the admin `bus_transit` module toggle is documented
  as the platform switch but the per-agency gate is the env allowlist; live
  Vercel preview, a real manager logo round-trip, and the clean-DB/Playwright
  runs not executed here (no reachable Docker daemon; dev-server cold compile
  exceeds the Playwright 300s webServer budget).

## 41. Branded bus-ticket emails (confirmation / reminder / cancellation)

- `src/lib/mail/ticketEmail.ts` — vendored pure renderer
  `renderTicketEmail({ kind, locale, data }) -> { subject, html, text }`
  (EN/FR, 600px table layout, brand #DC2626, agency logo + Eatalyft lockup,
  dark mode, plain-text part). Every field is escaped; only `https:` URLs are
  kept (data URIs dropped — Gmail blocks them; host the QR as a PNG URL).
  Unit-tested in `tests/ticket-email.test.ts` (escaping, URL filtering,
  Douala time, XAF EN/FR, seats, missing-optional fields).
- `sendEmail` (`src/lib/mail/mailgun.ts`) now forwards optional `text`,
  `tags` (`o:tag`), `replyTo` (`h:Reply-To`) and `noClickTracking`
  (`o:tracking-clicks: no`) — additive, existing callers unchanged.
- `triggerBusTicketBooked` uses the branded renderer when an https QR PNG URL
  is available (`p.qrUrl`, else `BUS_TICKET_QR_BASE/<ref>.png`), sending one
  email with html+text, `busTicketBooked`/`confirmation`/locale tags,
  click-tracking off and Reply-To support. Without a QR host it falls back to
  the legacy inline-QR template so nothing regresses.
- **QR (built, opaque):** `src/lib/tickets/qr-token.ts` — HMAC-SHA256 URL token
  (`eyt1.<payload>.<sig>`, payload = `{b:bookingId,e:exp}`; secret
  `TICKET_QR_SECRET`, 30-day default TTL) gates access to the PNG.
  `GET /api/tickets/[ticketId]/qr.png?t=` verifies the token (token bookingId
  must match the path) and renders **that token** as the QR content — no name,
  phone, amount or route text. A QR in an email/PDF is trivially forwarded or
  photographed, so it carries only a booking id, an expiry and an unforgeable
  signature. `POST /api/agency/validate-ticket` accepts `eyt1.` tokens (and
  legacy JSON/raw codes), verifies the signature, then applies the pure
  `decideTicketValidation` (`src/lib/tickets/validate.ts`): agency scope
  (admins exempt), station lock, trip match, duplicate boarding (409), payment
  (paid/confirmed) and cancelled/refunded. **Passenger name/seat are returned
  only on success**; every rejection omits the ticket object. Tested in
  `tests/tickets-qr-token.test.ts` and `tests/tickets-validate.test.ts`
  (forged/tampered/expired tokens, cancelled, wrong-agency, wrong-station,
  wrong-trip, unpaid, duplicate boarding) plus a regression guard that the
  QR route reads no PII fields.
- **Offline validation (documented follow-up, NOT built):** a compact payload
  signed with an asymmetric key (devices hold only the public key) could let
  stations validate without connectivity; still no name/phone in the payload.
  It is not implemented now.
- **Manifest verification QR:** the PDF footer QR encodes the verify URL
  (`/verify/manifest/<id>`); that page shows validity, counts and totals only
  (no names/phones/sellers), is public per `route-policy` (`PUBLIC_EXACT`),
  awaits Next 15 `params`, and is rate-limited per IP.
  (`tests/verify-manifest-page.test.ts`).
- **Agency logo source:** the manifest/print/PDF header reads the agency's
  uploaded profile picture (`agencies/{id}.logoUrl`, with fallbacks
  `logo`/`avatarUrl`/`photoURL`/`profilePictureUrl`/`imageUrl`); the profile
  editor already writes `logoUrl`, so profile and manifest stay one source.
  The dedicated upload route (`POST /api/agency/logo`) is manager-only,
  validates by **magic bytes** (PNG/JPEG only, SVG rejected, ≤1 MB), re-encodes
  with `sharp` to a bounded 512px PNG, stores an https public URL and writes
  `logoUrl`. As defense-in-depth the consumer (`loadAgencyLogoBytes`) also
  sniffs downloaded bytes and returns null for anything but PNG/JPEG, so an
  unvalidated legacy upload can never reach the manifest/PDF (initials badge
  fallback instead). Tested in `tests/manifests-logo.test.ts` +
  `tests/manifests-logo-upload.test.ts` (spoofed SVG, oversized, consumer
  rejection, manager-only/re-encode source assertions). The profile editor's
  legacy S3 uploader remains a fallback for environments without the bucket;
  the consumer check above makes it safe for manifests (recommended follow-up:
  retire that fallback).
- **Reminder + cancellation senders (built):**
  `triggerBusTicketReminder` (no-ops unless `reminderWindowOk` — departure is
  ahead and within 36h) and `triggerBusTicketCancelled` (carries optional
  `refundAmountXaf`/`refundNote`), both on `sendBusTicketLifecycle` reusing the
  same renderer, tags (`busTicket<kind>`), Reply-To, click-tracking off and a
  per-kind idempotency key. Unit-tested in `tests/ticket-email.test.ts`.
- **Reminder scheduler (built):** `GET|POST /api/cron/bus-reminders`
  (`vercel.json` daily `0 3 * * *`; Vercel Hobby = once/day) scans trips
  departing in the next **24–36h** and sends each paid ticket's reminder once,
  guarded by `reminderSentAt` on the ticket (failure leaves it unset so the next
  run retries). Cancelled/refunded/unpaid/outside-window tickets are skipped.
  Auth is `CRON_SECRET` (Bearer); if unset the route returns **503
  `CRON_SECRET_NOT_CONFIGURED`** instead of silently never sending. Pure
  decision logic in `src/lib/mail/reminder-schedule.ts`, tested in
  `tests/reminder-schedule.test.ts`. A Supabase `pg_cron` job was not chosen
  because the reminder path reuses the Node Mailgun sender/renderer; GitHub
  Actions scheduling was not chosen because Vercel crons are already configured
  for this project and need no extra secret plumbing.
- **Still follow-up (not built):** the offline asymmetric QR; real-inbox test
  sends (Gmail light/dark, Outlook, Apple Mail, phone) and SPF/DKIM/DMARC
  verification are done by hand, not here. `.env` additions:
  `TICKET_QR_SECRET`, `BUS_TICKET_QR_BASE`, `BUS_MANIFESTS_AGENCY_IDS`,
  `BUS_MANIFESTS_ENABLED`, `CRON_SECRET`.

## 42. Manifests follow-up: privacy, CI and build hygiene

- **Privacy (ITEM 1):** the ticket QR is opaque again (see �41). No PII is
  encoded; validation scope/status checks run server-side and PII is returned
  only to the authorized scanner.
- **Committed vs local (ITEM 2):** the `/verify/manifest/[id]` page (Next 15
  async `params`, rate-limited, totals-only) is committed here. Unrelated local
  edits � `api/notifications` (drops an `export`), `api/promotions/feed`
  (extracts `audienceOk` to `src/lib/promos/audience.ts`), the matching
  `tests/promo-feed-safety.test.ts` import, and the untracked
  `src/lib/promos/` � are NOT part of this branch and are left uncommitted
  (recommended branch: `refactor/promos-audience`). `vercel.json` is committed:
  `main` had `--max-old-space-size=6144`, this branch uses **4096** (the
  `tests/sourcemap-deletion-scope.test.ts` contract; Vercel OOM fix).
- **Build memory (ITEM 3):** `pdf.ts` now lazy-imports `pdf-lib`,
  `@pdf-lib/fontkit` and `qrcode` inside `buildManifestPdf`, and the QR route
  lazy-imports `qrcode`; the PDF module is referenced only by server routes.
  Vendored fonts are limited to the two used weights (400/700). The failing
  test was the NEW emulator rules file tripping the repo-wide
  `tests/firestore-database-id.test.ts` `.firestore()` guard (it is an emulator
  test context, not a database selector); that guard now excludes `tests/rules`.
- **CI (ITEM 5):** `.github/workflows/manifests-ci.yml` adds blocking `rules`
  (Java + Firestore emulator) and `db` (`RUN_RLS=1` clean-DB + RLS matrix)
  jobs, plus a preview `e2e` job (`deployment_status` / manual dispatch) with a
  10-minute Playwright `webServer` timeout and optional seeded-account auth
  (`E2E_AGENCY_EMAIL`/`E2E_AGENCY_PASSWORD` ? `tests/e2e/auth.setup.ts`).
  Until it runs on GitHub, **rules, RLS and migration order remain
  unverified** in this workspace. `vercel.json` `ignoreCommand` previously
  skipped every non-`main` ref (so no preview existed for the e2e job); it now
  also builds `feat/bus-trip-manifests` — remove that allowance before merging.
- **Firestore rules (ITEM 6):** `sub_agents` update now allows an agency owner
  to reassign a sub-agent **between agencies they own** (and suspend/reactivate)
  while still blocking self-moves and moves to an agency they do not own;
  admins may reassign anywhere. Allowed paths are tested in
  `tests/rules/firestore.rules.test.ts`. Vercel does NOT deploy Firestore
  rules � run, in order: (1) `npm run test:rules` green, (2) deploy rules so
  the UI's permitted writes match, (3) merge/enable:
  `npx firebase deploy --only firestore:rules --project studio-5970129460-290fb`.
- **Cron (ITEM 7):** `/api/cron/bus-reminders` + daily Vercel cron (see �41).
  Set `CRON_SECRET` in Vercel (Production and Preview); unset ? 503.

## 43. Manifest store moved to Firestore (no Postgres)

Generation failed live with `MANIFEST_STORE_FAILED: Could not find the table
'public.bus_manifests' in the schema cache` � the ITEM 9 migrations were never
applied. Rather than provision SQL, manifestation persistence now uses the same
Firebase project as the rest of the app:

- `bus_manifests/{id}` � metadata (snake_case shape preserved).
- `bus_manifests/{id}/bus_manifest_items/{sha}` � one row per ticket.
- `bus_manifests/{id}/pdf_chunks/{idx}` � the PDF split into <1 MiB docs
  (Firestore caps a document at 1 MiB); the live probe stored a 900 KB PDF as
  two chunks and reassembled it byte-identical.
- `bus_manifest_hashes/{sha(trip+hash)}` � idempotency lock; a re-generate with
  the same data hash returns the existing version.
- `bus_manifest_counters/{tripId}` � monotonic version counter (transactional).
- `bus_manifest_downloads/{auto}` � audit trail.

`src/lib/manifests/supabase.ts` is deleted; `src/lib/manifests/store.ts` is the
only store. Queries avoid composite indexes (single equality filter, sorted
client-side). PDFs are no longer served from Supabase Storage (the
`trip-manifests` bucket never existed): `/pdf` mints a 120s HMAC capability
token (`MANIFEST_PDF_SECRET` || `TICKET_QR_SECRET` || `CRON_SECRET`) and
`/api/bus/manifests/[id]/file?t=�` streams the bytes. The Supabase migrations,
RLS tests and the CI `db` job remain for the tables they cover, but manifests no
longer depend on them.

## 44. Role auth redesign and the signup-to-login fix (branch `auth/role-auth-redesign`)

### Shared auth surface (ITEM 1)

Every redesigned login and signup renders `RoleAuthShell`; role copy, hero,
paths and dashboard targets come from `ROLE_CONFIG` plus the shell copy map.
There are no per-role copies of the form shell.

| Role | Login | Signup | Signup access | Post-signup |
|---|---|---|---|---|
| customer | `/user/login` | `/user/signup` | self-signup (WhatsApp OTP) | `/user/dashboard` |
| vendor (shop/store alias) | `/vendor/login` | `/vendor/signup` | self-signup | `/vendor/dashboard` |
| hotel | `/hotel/login` | `/hotel/signup` | self-signup | `/hotel/dashboard` |
| handyman | `/handyman/login` | `/handyman/signup` | self-signup | `/handyman/dashboard` |
| nanny | `/nanny/login` | `/nanny/signup` | self-signup | `/nanny/dashboard` |
| agent | `/agent/login` | `/agent/signup` | self-signup | `/agent/pending` while status gates |
| driver | `/driver/login` | `/driver/signup` | self-signup (documents) | `/driver/pending` while status gates |
| creator (influencer alias) | `/creator/login` | `/creator/signup` | self-signup | `/creator/dashboard` |
| agency / bus operator | `/agency/login` | `/agency/signup` | self-signup | `/agency/dashboard` |
| admin / superadmin | `/admin/login` | none | invite-only | `/admin/dashboard` |
| dispatch | `/dispatch/login` | none | invite-only | `/dispatch/dashboard` |
| station | `/station/login` | none | invite-only (agency creates) | `/station/dashboard` |
| ledger | `/ledger/login` | none | invite-only | `/ledger/dashboard` |
| staff | `/staff/login` | none | invite-only | `/staff/dashboard` |
| realtor / owner | `/realtor/login` | none | invite-only | `/realtor/dashboard` |

`/forgot-password?role=<role>` now uses the same shell (`type="forgot"`) and
returns to that role's login. `/user/signup` keeps the shared WhatsApp OTP flow
inside the shell.

### Root cause and fix (ITEM 2)

The redirect loop had several independent causes, all fixed in shared code:

1. Signup success handlers hard-coded `/{role}/login` after a failed completion.
   They now stay on the signup screen with a localised retry message.
2. `POST /api/auth/session` inferred claim-less roles from a collection list
   that omitted `hotels`, `bus_operators`, `agents` and `realtors`. The list now
   lives once in `src/lib/auth/session-role-fallback.ts`; the client resolver
   reads the same set.
3. `src/firebase/provider.tsx` checked the HttpOnly session cookie with
   `document.cookie` (always false) and re-minted a role-less token. It now
   mints once per load and carries the resolved role.
4. Firebase's first `onAuthStateChanged(null)` emission cleared a valid session
   during IndexedDB restore. The provider waits for `authStateReady()` first.
5. A just-created pending account was sent to a dashboard its portal did not
   gate. `getPostSignupDestination` is the only destination function; pending
   pages are used only for portals that actually enforce status (agent, driver).
   Vendor/hotel/handyman/nanny/creator/agency keep their previous dashboard
   until their status gates are approved.
6. Creator and agency signup wrote directly from the browser and were denied by
   Firestore rules. Both now call `/api/auth/signup`; the server writes the
   profile plus the `users` mirror (creator) and `agency_managers` + `fleet`
   (agency).

Runtime evidence (Firebase emulator, `demo-eatalyft`): vendor, hotel, handyman,
nanny, agent, creator and agency each land on the destination above, keep the
HttpOnly `__eatalyft_session` cookie and keep the destination after reload.
Agent and driver land on their pending page. The flow scripts are in the
temporary QA workspace (`auth-*-flow.js`) and are not committed.

### Validation and errors (ITEM 4)

`src/lib/auth/signup-schemas.ts` owns every signup schema and returns EN or FR
messages from one dictionary. `src/lib/auth/auth-errors.ts` maps Firebase codes
and API errors to fixed localised copy; raw backend text is never shown.
`tests/auth-validation.test.ts` asserts both languages for every form and that
unknown errors do not echo server text. Changing language clears stale field
errors.

### Emulator support

`firebase.json` declares the Auth emulator; `src/lib/firebase/client.ts` and
`src/lib/firebase-admin.ts` connect when the emulator env vars are present.
`.env.local` stays uncommitted.

---

## Transactional Email Infrastructure (Resend + Mailgun)

### 1. Architecture Flow

```text
EataLyft Business Logic (PayCore / KYC / Boxo / Wallet / Payouts)
        ↓
Notification Service (src/lib/payments/notifications.ts, src/lib/notifications.ts)
        ↓
Email Service (src/lib/email/service.ts)
        ↓
Email Provider Abstraction (src/lib/email/provider.ts)
 ┌───────────────┐
 │               │
Resend         Mailgun
 │               │
 └───────┬───────┘
         ↓
   Email Delivery (Supabase email_deliveries audit + retries)
```

Business logic NEVER instantiates `new Resend(...)` or `mailgun.messages.create(...)` directly.
All application logic dispatches via `emailService.send(...)` with typed event variables.

### 2. Provider Selection & Environment Variables

Controlled via `EMAIL_PROVIDER`:
- `EMAIL_PROVIDER=resend`: Requires `RESEND_API_KEY`. Does NOT require Mailgun credentials.
- `EMAIL_PROVIDER=mailgun`: Requires `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, and optionally `MAILGUN_BASE_URL` (`https://api.mailgun.net` or `https://api.eu.mailgun.net`). Does NOT require Resend credentials.
- Common variables: `EMAIL_FROM`, `EMAIL_REPLY_TO`, `EMAIL_MAX_RETRIES`.

Provider switching occurs strictly via environment configuration with zero business logic changes.

### 3. Email Event Catalog

- **PayCore Payments**: `PAYMENT_CREATED`, `PAYMENT_PENDING`, `PAYMENT_SUCCESSFUL`, `PAYMENT_FAILED`
- **Deposits**: `DEPOSIT_SUCCESSFUL`, `DEPOSIT_FAILED`
- **Withdrawals / Payouts**: `PAYOUT_CREATED`, `PAYOUT_PENDING`, `PAYOUT_SUCCESSFUL`, `PAYOUT_FAILED`
- **Refunds**: `REFUND_CREATED`, `REFUND_SUCCESSFUL`, `REFUND_FAILED`
- **KYC**: `KYC_STARTED`, `KYC_IN_REVIEW`, `KYC_VERIFIED`, `KYC_REJECTED`, `KYC_FAILED`, `KYC_EXPIRED`
- **Boxo Super-App**: `BOXO_ORDER_CREATED`, `BOXO_PAYMENT_SUCCESSFUL`, `BOXO_PAYMENT_FAILED`, `BOXO_FULFILLMENT_SUCCESSFUL`, `BOXO_FULFILLMENT_FAILED`

### 4. Idempotency & Concurrency Guard

Every transactional send carries a stable logical `idempotencyKey`:
- Format: `deposit-success:<ref>`, `payout-success:<ref>`, `kyc-verified:<uid>`, `boxo-payment-success:<order_id>`.
- Prior to send, `email_deliveries` is checked for an existing record.
- If already `SENT`, the duplicate send is suppressed and `{ deduped: true }` is returned.
- If currently `PENDING` within lock TTL (2 minutes), duplicate parallel execution is skipped.

### 5. Failure Isolation & Downstream Safety

- **Authoritative Financial State**: Database commits, ledger entries, and wallet balance updates are committed before email dispatch.
- **Non-Fatal Downstream**: Email provider failure NEVER throws an unhandled exception or causes rollback of financial transactions.
- **Delivery Record**: Every delivery attempt is tracked in `email_deliveries` (`PENDING`, `SENT`, `FAILED`, `DEAD_LETTER`).

### 6. Retry Behavior

- Failed sends retry up to `EMAIL_MAX_RETRIES` (default: 3) using exponential backoff (500ms, 1000ms, 2000ms).
- When retries are exhausted, the record transitions to `DEAD_LETTER` with the sanitized error message recorded in `last_error`.

### 7. Security & Privacy

- `RESEND_API_KEY` and `MAILGUN_API_KEY` are server-side only and never exposed in client bundles or API error payloads.
- Sensitive financial data (e.g. withdrawal accounts, phone numbers) are masked (e.g. `****1234`).
- Recipient email addresses are resolved strictly from server-side trusted user profiles (`resolveTrustedUserProfile`) to prevent client-side address spoofing.
- Internal database IDs, ledger transaction IDs, and webhook secrets are never exposed in email bodies.

