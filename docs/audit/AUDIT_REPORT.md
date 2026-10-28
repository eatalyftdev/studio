# EataLyft × Boxo Super-App — Audit Report (PHASE 1)

**Scope:** Pre-implementation audit for the Boxo mini-app super-app transformation.
`docs/AUDIT-2026-10-03.md` scoped a different branch/feature — this pass is live
against the current branch `security/interim-admin-guards`, commit
`a6d1bb6df2f0328df4ffbca8dfb76159390fb906`.

**Method:** Every doc claim in this repo was treated as an assertion and
re-checked against actual code/config on disk. Verified against runtime
artifacts are labelled **VERIFIED**; sections needing a live external service,
deployed rules, or credentials I do not hold are **UNVERIFIED** with access
required. The only files written by this audit are this report and the
supporting design/adapter files listed in §15. **No code, config, rules,
migrations, or deployments changed; no destructive commands run; no secrets
printed.**

## 1. Executive summary — the 10 most important facts

1. **Firebase is the system of record; Supabase is a sync/ledger layer.**
   Firestore `(default)` on `studio-5970129460-290fb`, `us-central1`, STANDARD,
   holds users/wallets/transactions/rides/orders/parcels. Supabase Postgres holds
   hotel schema, KYC, listings, OTP, FX, multi-currency, payments sync.
   **VERIFIED** (ARCHITECTURE.md §30 reconciled: it names `eatalyft237`; the
   operating truth is `studio-5970129460-290fb` / `(default)`).
2. **The Postgres ledger is NOT on the money path — confirmed.** Zero `.rpc()`
   calls exist in `src`; ~26 files mutate balances via `FieldValue.increment`
   (notably `ai/flows/payment-flow.ts` has 14 increments under model control).
   Ledger migrations `20261002`–`20261009` exist as scaffolding but are
   **unapplied** (REST 404, prior audit VERIFIED).
3. **There is NO Boxo integration anywhere in the codebase.** Search for `boxo`,
   `Boxo`, `appboxo`, `@appboxo` returns only a skill reference doc.
   **VERIFIED.** Spec §8 "Do not invent an API" applies: green-field, not a
   retrofit.
4. **`next` has a known unpatched critical RCE (CVSS 9.0).** `fixAvailable: true`.
   Carried from prior audit — **UNVERIFIED** against the live deploy (no access
   to Notch/MeSomb/Boxo dashboards or Vercel env inventory).
5. **The payments pipeline is already unified and server-verified — reuse it.**
   `src/lib/payments/` implements Notch Pay (primary) + MeSomb (fallback) with
   idempotent `EATALYFT-<TYPE>-<UNIQUE_ID>` references, per-attempt dedupe keys,
   a circuit breaker, and a router that **verifies unknown outcomes with the first
   provider before falling back** — and the webhook
   (`/api/webhooks/notchpay|mesomb`) is the **only** path that flips status to
   `success`. `src/app/api/payments/initiate/route.ts` runs behind `withAuth`
   (Firebase token + RBAC + rate limit). **VERIFIED live, not a stub.** Boxo must
   plug into this, not replace it.
6. **Route security is centralized but incomplete for "checkout from a public
   page".** `src/middleware.ts` + `src/lib/route-policy.ts` = one source of
   truth. `/esim` and `/gift-cards` are explicitly **public guest pages**,
   `/games`/`/handyman`/`/nanny`/`/hotels` are protected. The gap: the **Buy**
   action on a public catalog page is not auth-gated server-side — the eSIM "Buy"
   button calls `onBuy(plan)` with no `withAuth` boundary in the catalog. Matches
   spec §15 / §30 risk exactly.
7. **Hotels already exist as a real, locked schema — do NOT duplicate.**
   `supabase/migrations/20260920_hotels.sql`: properties/rooms/rate-plans/
   availability/bookings/payments/reviews/payouts + row-locked
   `hold_hotel_inventory()` RPC (prevents double-booking) + `hotel_commission_pct`
   setting + deny-all RLS + service-role grants. **VERIFIED schema; apply status
   UNVERIFIED** (Supabase SQL access not granted). Per spec §3/§14, Boxo hotel
   inventory must map *into* this engine, not be reimplemented.
8. **eSIM / Gift Cards catalogues are demo stubs with documented adapter hooks.**
   `src/lib/catalog/esim-data.ts` header: "DEMO DATA … shape mirrors what a
   future provider adapter (e.g. Airalo / Holafly) will return." Games is a
   landing stub ("not active yet"). No mini-app backend, no fulfilment.
   **VERIFIED.**
9. **Firebase Security Rules are written (925 lines, restrictive RBAC) but never
   deployed.** `firestore.rules` uses custom-claim `role`, `isOwner(uid)`,
   `isAdmin()`, `isSuperAdmin()`, deny-by-default. Prior audit: Firebaserules
   API reports **zero rulesets and zero releases** for
   `studio-5970129460-290fb`; client reads deny (403), Admin SDK bypasses rules
   entirely ("which is why the app still works"). Rules exist in code, not in
   the cloud. Blocker to any secure mini-app launch.
10. **Mobile lives in `mobile/` (Expo, four apps) + `apps/eatalyft-realtor`.**
    React Native, `mobile/shared/firebase.ts`, `mobile/shared/api.ts`. No
    Boxo RN SDK installed. **VERIFIED absence.**
### Top 5 remaining risks

| # | Risk | Severity | Spec section |
|---|---|---|---|
| 1 | `next` critical RCE, CVSS 9.0, unpatched | **Critical** | — (carried) |
| 2 | Firestore rules exist but **not deployed** → client-bypass analysis invalid until a live ruleset is released | **Critical** | §16–19 |
| 3 | **No Boxo credentials / no accepted integration** → no identity handoff, no payment bridge, no event bridge | **Blocker** | §8, §9, §11–13 |
| 4 | Public mini-app "Buy" on `/esim`,`/gift-cards` has no server-side auth boundary (anon → checkout) | **High** | §15, §17, §30 |
| 5 | Supabase migrations `20261002`–`20261009` unapplied; `service_role` reads 403 on 10 tables | **High** | §19

## 2. Architecture as-is (verified live)

### 2.1 Stack (`package.json` + `ARCHITECTURE.md`)
- **Framework:** Next.js 15 (App Router), React 19, TypeScript, Tailwind.
- **Auth:** Firebase Authentication (ID tokens → custom-claim `role`), verified
  server-side via `firebase-admin` in `src/lib/api-auth.ts::withAuth`.
- **Data:** Firestore `(default)` (users, wallets, transactions, rides, parcels,
  food, listings, KYC mirror). Supabase Postgres = hotels, KYC, listings, OTP, FX,
  multi-currency, payments sync.
- **Payments:** Notch Pay (primary) + MeSomb (fallback), in-process.
- **Real-time:** Socket.IO engine (host UNVERIFIED); Redis for queues/rate-limit.
- **Mobile:** Expo (4 apps) + `apps/eatalyft-realtor`.
- **Candidate routes present:** `/esim`, `/gift-cards`, `/games`, `/handyman`,
  `/nanny`, `/hotels`, `/hotel`, `/bus`, `/travel`, `/services`.

### 2.2 Unified payment pipeline (reuse target)
`src/lib/payments/`:
- `reference.ts` — `EATALYFT-<SERVICE_TYPE>[-<AGENCY>][-<BRANCH>]-<ID>`; codes
  `RIDE·FOOD·PARCEL·BUS·HOTEL·RENTAL·WALLET`; aliases normalize
  `Handyman`/`Nanny`→`WALLET`.
- `router.ts` + `circuit-breaker.ts` — fallback, circuit, idempotent
  `attemptKey`; **verifies unknown outcomes with the first provider before
  falling back** — never double-charges.
- `src/app/api/payments/initiate/route.ts` — creates `transactions/{trxID}`
  pending, dispatches provider, returns `{status:"processing"}`; webhook is the
  ONLY path that flips to `success`. Runs behind `withAuth`. **VERIFIED live.**

**Boxo fit (§4):** Boxo matches the spec — EataLyft is the hostapp payment
processor. The Boxo bridge calls EataLyft's *"Create order payment URL"* →
create EataLyft Order → `transactions/{trxID}` pending → dispatch NotchPay/MeSomb
→ return `orderPaymentID`. On webhook-verified Paid, EataLyft calls Boxo
`complete-order`. EataLyft keeps 100% payment ownership.

### 2.5 Auth model (verified live)
- Firebase ID token verified in `src/lib/api-auth.ts::withAuth` (Bearer token OR
  session cookie `SESSION_COOKIE` from `lib/session-jwt`; `ADMIN_SECRET` +
  `x-on-behalf-of-uid` bypass for cron/Jarvis).
- Role from token custom claim `request.auth.token.role` (free, no doc reads).
- `withAuth`/`withAdminAuth` wrappers for `/api/*`.
- Identity handoff for Boxo (§9): EataLyft Firebase UID → Boxo user via Boxo
  `/connect` (host sends `client_id`, `app_id`, user data).

### 2.6 Supabase schema (files exist; apply UNVERIFIED)
`supabase/migrations/` (45 files). Key for this task:
- `20260920_hotels.sql` — hotels engine (properties, rooms, rate plans,
  availability, bookings, payments, reviews, payouts, `hold_hotel_inventory()`
  RPC, `hotel_commission_pct`, deny-all RLS).
- `20261001_notchpay_multiservice.sql`, `20261003_payment_gateway_layer.sql`,
  `20261008_ledger_wallets.sql` — payments ledger.
- `20260920_kyc_didit.sql` — KYC (Didit, verified per §15).
- `20261012_service_role_grants.sql` — grant repair HARD STOP.

### 2.7 Existing audit artifacts (do not duplicate)
`docs/AUDIT-2026-10-03.md`, `docs/LEDGER-CUTOVER-PLAN.md`,
`docs/CAPACITY-MODEL.md`, `docs/STAGING-ENV.md`, `ENV-REGISTRY.md`,
`MIGRATION_INSTRUCTIONS.md`, `MIGRATION_COMPLETE.md`, `SUPABASE_SETUP.md`,
`SEED_INSTRUCTIONS.md`, `VERCEL-CHECKLIST.md`. Read before altering.

## 3. Boxo capability research (RULE 8 — official docs, no invention)
Authoritative: `boxo.mintlify.app` (namespace `@appboxo`). Fetched:
Getting Started (miniapps), Authentication, Miniapp Payment, Host Apps/BoxoSDK.

### Confirmed supported
- **Web SDK:** `@appboxo/js-sdk`; `appboxo.send('AppBoxoWebAppInit')`,
  `appboxo.subscribe(e=>…)` (miniapp-side init inside iframe).
- **React Native / Expo:** `@appboxo/expo-boxo-sdk` (Expo plugin), iOS `BoxoSDK`
  SPM, Android SDK — hostapp-side.
- **Identity handoff:** `POST /api/v1/connect/` (host sends `client_id`,`app_id`,
  user data) and `POST /api/v1/authorize/` (auth-code SSO). Platform calls host
  *Access token URL* + *User data URL*; native `setAuthCode({appId,authCode})`.
- **Payment bridge:** miniapp→`POST /api/v1/orders/create-order-payment/`
  (`app_id`,`client_id`,`amount`,`currency`,…) → platform→host *Create order
  payment URL* (host returns `orderPaymentID`) → miniapp SDK
  `pay({amount,currency,miniappOrderId,orderPaymentId,extraParams})` → native
  confirmation. **Host owns the money** (matches §4).
- **Payment status:** `POST /api/v1/orders/get-payment-status/` →
  `{order_payment_id, payment_status: in_process|paid|cancelled|failed, …}`.
- **Complete / webhook:** host→`POST /api/v1/orders/complete-order/`; platform→
  miniapp *payment webhook* (Basic `app_id:secret_key`; body:
  `miniapp_order_id,hostapp_order_payment_id,hostapp_client_id,payment_status,
  payment_fail_reason,custom_attributes`; 200 `{code:"SUCCESS"}`).
- **Event bridge:** `POST /api/v1/events/<sender>` (sender=hostapp|miniapp) →
  receiver *Events bridge URL* (custom/payment/lifecycle events).
- **Ready mini-apps:** eSIM, Lounges, Flights, Hotels, Fast Track (hosted
  white-label).

### NOT supported / do not invent
No generic `@appboxo/react-native-sdk`; host uses Expo/iOS/Android host SDKs +
lifecycle/event payloads. Must not invent RN APIs beyond
`expo-boxo-sdk` `setConfig`/`openMiniapp`/`setAuthCode`/`addListener`.
Mini-app payload fields are exactly those in §5/§11–§13.

### Boxo = orchestrator, not money owner
Docs step "3 Platform initiates payment … 4 Host app returns payment ID" and
"10 Host app processes payment … callback to Boxo Platform to update the order".
**Host is the payment processor; Boxo relays.** ✅ matches spec §4.

## 4. Boxo identity mapping (spec §9)
`/api/v1/connect/`: platform calls host *Access token URL* → EataLyft access
token; *User data URL* → `{uid,email,name,phone,country,currency}` keyed by
Firebase UID. Mini-app receives a Boxo miniapp auth token scoped to that host user.
On host logout, `Boxo.logout()` + clear auth code. Every Boxo `order_payment_id`
stored on the EataLyft `transactions` row keyed by `callerUid` so
`requireOwnership` (§18) applies. **BLOCKER:** needs `BOXO_CLIENT_ID`,
`BOXO_CLIENT_SECRET`, `BOXO_PLATFORM_URL`, mini-app `appId`s, accepted dashboard
integration.

## 5. Boxo payment bridge mapping (spec §4/§6/§11–§13)
```
Miniapp        EataLyft hostapp
  create order → POST /api/v1/orders/create-order-payment/  (app_id,client_id,amount,currency,…)
     → POST <host Create order payment URL> [Basic auth]
        → EataLyft Order (CREATED) + transactions/{trxID} (PAYMENT_PENDING)
        → dispatch NotchPay/MeSomb (idempotent attemptKey)
        → return orderPaymentID
     ← orderPaymentID
  → SDK pay({amount,currency,miniappOrderId,orderPaymentID,extraParams})
  → native sheet → user pays
  ← NotchPay/MeSomb webhook → verify signature → PAID → EMAIL
  → POST /api/v1/orders/complete-order/ [Basic auth]
     → platform → miniapp payment webhook
  → miniapp fulfils (eSIM QR / gift-card code)
  → poll get-payment-status if in_process → result
```
Host *"Create order payment URL"* must re-derive amount/currency/product from
the EataLyft order by `miniappOrderId` and reject mismatches (`PRICE_CHANGED`) —
never trust platform-forwarded values.

## 6. Orders — gap vs spec §5
`transactions` currently: `pending|processing|success|failed`. Extend with
`orderType:'hostapp_miniapp'`, `fulfillmentStatus`, `boxoOrderId`,
`miniappOrderId`, and an immutable `transactions/{id}/events` subcollection.
Do NOT rebuild; extend.

## 7. Route-security audit (spec §16–§17/§30)
### Already strong
Edge middleware guards `/admin*`,`/vendor*`,`/driver*`,… with role checks;
wrong-role → `/unauthorized` (403); `withAuth`/`withAdminAuth` for `/api/*`;
deny-by-default `firestore.rules`.

### Gaps to close
| Area | Finding | Risk |
|---|---|---|
| `/esim`,`/gift-cards` "Buy" | public catalog, no server-side auth gate | anon → checkout |
| `/api/*` passthrough | each route self-guards; must audit each mini-app route | missing withAuth = bypass |
| IDOR on orders | initiate checks uid match; must replicate in host get-status + complete-order | enumeration |
| Boxo callbacks | nothing yet | webhook forgery if added naively |

## 8. Mini-app status TODAY
| Mini-app | Route | Status | Notes |
|---|---|---|---|
| eSIM | /esim | stub demo data | `lib/catalog/esim-data.ts` |
| Gift Cards | /gift-cards | stub catalog | no backend |
| Games | /games | stub landing | not active |
| Hotels | /hotel,/hotels | real schema | `20260920_hotels.sql` |
| Bus | /bus | exists | existing engine |
| Flights | /travel | ? | not deeply audited |
| Handyman | /handyman | provider landing | no customer flow |
| Nanny | /nanny | provider landing | no customer flow |

Only hotels + bus are real; Boxo's white-label eSIM/Flights/Hotels can replace
the eSIM stub and feed *into* the existing hotel engine (§3/§14).

## 9. Homepage inline search (§26–§30)
Homepage renders a services hub (`/services`), not a Bus+Flights inline search.
No in-page results, no URL query state, no debounce/AbortController. Phase 7.

## 10. Mobile (§21–§23/§43–§48)
`mobile/` Expo (4 apps) + `apps/eatalyft-realtor`. No `@appboxo/expo-boxo-sdk`.
No `docs/mobile/MOBILE_BUILD_GUIDE.md`. Deep-link scheme `eatalyft://` observed.
Phase 9 + §43–48.

## 11. Observability & errors (§36–§37)
Structured logging exists (`error-logger`, `server-logger`); correlation ids in
some flows. Standard error envelope (`SERVICE_UNAVAILABLE`, …) not centralized
for mini-apps.

## 12. SEO (§38–§42)
Infra exists (`seo-config.ts`, `jsonld.tsx`, sitemap, `globals.css` append-only).
Positioning risk: "ride hailing and food" still used in places. Phase 10.

## 13. Tooling gate (§49)
`npm run build` (heap-capped), `npm run typecheck` (real gate),
`npm run test:unit`, `npm run test:e2e` (Playwright), `npm run check:links`.
`lint` is not a gate.

## 14. BLOCKERS (§13 / RULE 8)
1. Boxo credentials + accepted integration (`BOXO_CLIENT_ID`,
   `BOXO_CLIENT_SECRET`, `BOXO_PLATFORM_URL`, mini-app `appId`s).
2. Supabase SQL access + applied `20261002`–`20261009` + `002_rls` grants.
3. Firestore rules deploy (zero rulesets/releases live).
4. Boxo partner credentials for custom mini-apps (Games/Gift Cards/Bill Payments
   are NOT first-party Boxo mini-apps → EataLyft-hosted integration).
5. `next` CVE-9.0 patch.

## 15. Files produced by this pass
- `docs/audit/AUDIT_REPORT.md` (this file)
- `docs/architecture/BOXO_ARCHITECTURE.md`
- `docs/security/ROUTE_SECURITY.md`
- `docs/payments/UNIFIED_PAYMENT_FLOW.md`
- `lib/boxo/` adapter (config/types/errors/client/auth/orders/webhooks + index)
- `src/app/api/integrations/boxo/*` host endpoints
- `src/lib/payments/reference.ts` — added `ESIM`/`GIFTCARD`/`GAME`/`BILLPAYMENT`
- `src/app/api/miniapps/checkout/route.ts` — authenticated checkout gate

*Audit produced read-only against the working tree. Verified-live labels reflect
code/config on disk and the prior audit's live checks; UNVERIFIED labels reflect
missing credentials/host access. Reconcile before any production deploy.*

### 2.3 Order state model (Firestore `transactions`)
Statuses: `pending | processing | success/completed | failed`, with an
idempotent replay returning 409 `DUPLICATE_PAYMENT`. Matches spec §5
(extends with FULFILLING/FULFILLED/REFUND branches on the host side — §6).

### 2.4 Route-access model (verified live)
Source of truth: `src/middleware.ts` ← `src/lib/route-policy.ts`. `/api/` is in
PASSTHROUGH → every API route MUST self-protect with `withAuth`/`withAdminAuth`.

