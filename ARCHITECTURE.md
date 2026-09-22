# EataLyft Technologies — Architecture Reference

> **Stack**: Next.js 15 (App Router) · Firebase Auth + Firestore · Supabase (payments sync only) · Socket.IO real-time engine · MeSomb SDK (in-system) · Expo/React Native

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
| `transactions` | Doc ID = prefixed `trxID` (EATALYFT-*); status-driven by webhook |
| `payments` | Mirror doc clients listen to for realtime status |
| `payment_sync_outbox` | Pending mirror writes for Supabase sync |
| `mesomb_events` | Raw MeSomb webhook events (audit/dedup) |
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
- Payment sync (MeSomb/EataPay transactions)
- Mailgun configuration storage (`mailgun_api_key`, `mailgun_domain`, etc.)

**Critical rules:**
- Every Supabase client must set `persistSession: false`
- Never call `.auth.*` on any Supabase client
- Mobile apps never call Supabase directly — all writes go through Next.js API routes

---

## 5. Payments — In-System MeSomb (no microservice)

MeSomb runs **directly inside the Next.js server runtime** (`@hachther/mesomb` SDK).
The standalone EataPay microservice (`eatapay.eatalyft.cm`) is **retired** — it is
only reachable if `USE_EXTERNAL_PAYMENT_SERVICE=true` is explicitly set.
Final payment outcomes come ONLY from the main-app webhook.

```
Client ──POST /api/payments/initiate──► Next.js
                                          │  withAuth + rate-limit
                                          ▼
                               payment_requests/{id} (manifest)
                                          │  transactions/{trxID} (pending)
                                          ▼
                        mesomb-client.collectPayment  (native-first)
                                          │  PaymentOperation.makeCollect
                                          │    { payer, trxID, nonce, mode, feesIncluded }
                                          ▼
                                        MeSomb (USSD prompt on handset)
                                          │  webhook event → /api/webhook/mesomb
                                          ▼
                              verify X-MeSomb-Webhook-Signature (HMAC-SHA256,
                              t=<ts>.rawBody, 5-min replay tolerance, constant-time)
                                          ▼
                          Firestore transaction:
                            • transactions/{trxID} → success|failed
                            • payments/{trxID}     → mirror (realtime listeners)
                            • wallets/{uid}        → credit (ONLY here)
                            • payment_requests → SUCCESS / mission activation
                                          ▼
                         WebSocket push "payment:status" → user:{uid} room
                                          ▼
                     syncPaymentFinal → Supabase + FCM/WhatsApp notifications
```

**Key files**
- `src/lib/mesomb-service.ts` — native SDK wrapper (collect / deposit / checkStatus).
  SDK v1.1.1 contract: `makeCollect` uses `payer`, `makeDeposit` uses `receiver`;
  `trxID` is echoed back as `reference` on every webhook event (reconciliation key);
  `TransactionResponse` exposes props + `isOperationSuccess()`/`isTransactionSuccess()`
  (no getters).
- `src/lib/mesomb-client.ts` — typed client over the service; legacy microservice
  dispatch only under `USE_EXTERNAL_PAYMENT_SERVICE=true`.
- `src/app/api/payments/initiate/route.ts` — dispatch node (manifest → dispatch →
  `processing`). Never credits wallets.
- `src/app/api/webhook/mesomb/route.ts` — SINGLE source of truth for outcomes.
- `src/lib/payments/webhook.ts` — shared webhook signature verifier (all providers).
- `src/lib/payments/providers/` — adapter seam + provider registry:
  `PaymentsProvider` interface (`initiate`/`deposit`/`check`/`verifyWebhook`).
  `resolveProviderForService("MTN")` → MeSomb adapter. Cards/bank/remittance
  providers register here without touching route handlers.

**Webhook verification (MeSomb v2 scheme)**
```
X-MeSomb-Webhook-Signature: t=<unix_ts>,v1=<hmac-sha256 hex>
signedPayload = `${timestamp}.${rawBody}`   secret = MESOMB_WEBHOOK_SECRET
```
Rejection policy: missing/empty body → 400; missing/invalid header, stale
timestamp (>5 min) or failed constant-time compare → 401 (never enters logic).

**trxID contract** — every reference is prefixed for reconciliation:
`EATALYFT-RIDE-<id>`, `EATALYFT-FOOD-<id>`, `EATALYFT-PARCEL-<id>`,
`EATALYFT-BUS-<id>`, `EATALYFT-HOTEL-<id>`, `EATALYFT-WALLET-<uid>-<ts>`.
The webhook looks up `transactions/{reference}` directly.

**Status mapping (webhook only)** — `SUCCESSFUL|SUCCESS|COMPLETED|PAID → success`,
`FAILED|FAIL|ERROR|CANCELLED|EXPIRED → failed`, else `processing`. `event.message`
is a display string and is NEVER used for status.

**Realtime for mobile + PWA** — after commit, the webhook emits
`payment:status` to `user:{uid}` via the WebSocket engine internal endpoint
(`WEBSOCKET_INTERNAL_URL` + `WEBSOCKET_SECRET`). Firestore `payments/{trxID}`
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
- Public: `GET /api/fx/rates`, `POST /api/fx/quote`, `GET /api/fx/detect`, `GET /api/fx/currencies`, `GET|POST /api/fx/refresh` (cron via `ADMIN_SECRET`/`CRON_SECRET` bearer, or admin with `rates:override`; Vercel cron `*/15 * * * *` in `vercel.json`).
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
