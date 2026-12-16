# EataLyft v2 Architecture — Fintech & Super-App Platform

**Last Updated:** 2026-12-12  
**Repository:** `eatalyftdev/studio`  
**Primary Branch:** `main`  
**Deployment Target:** Vercel (web) + Expo/EAS (mobile)

---

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        EataLyft Super-App                           │
├─────────────────────────────────────────────────────────────────────┤
│  Web (Next.js 15, App Router)          │  Mobile (Expo Router 49)  │
│  ────────────────────────────────────  │  ────────────────────────  │
│  • Customer Portal (/user/*)           │  • Customer App (tabs)    │
│  • Admin Ops Panels (/admin/*)         │  • Auth Flow (auth/*)     │
│  • Role-Specific Panels:               │  • Onboarding             │
│    - Agency (/agency/*)                │  • Biometric Auth         │
│    - Station (/station/*)              │  • KYC/Verification       │
│    - Dispatch (/dispatch/*)            │                             │
│    - Ledger (/ledger/*)                │                             │
│    - Driver (/driver/*)                │                             │
│    - Agent (/agent/*)                  │                             │
│    - Vendor/Shop (/vendor/*)           │                             │
│    - Hotel (/hotel/*)                  │                             │
│    - Realtor (/realtor/*) [PENDING]    │                             │
│    - Creator (/creator/*)              │                             │
│  • Public Marketing (/*, /services/*)  │                             │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Shared Services Layer                            │
├─────────────────────────────────────────────────────────────────────┤
│  • Authentication (Firebase Auth + HttpOnly session cookie)        │
│  • Authorization (RBAC via custom claims + Firestore rules)        │
│  • Payments Core (EataPay) — Wallet, FX, Payouts, Deposits         │
│  • Notifications (Realtime + Email via Resend/Mailgun)             │
│  • Boxo Mini-App Integration (Firebase-backed)                     │
│  • Email Service (Provider abstraction: Resend / Mailgun)          │
│  • KYC/Identity (Didit v3)                                         │
└─────────────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
┌──────────────────┐ ┌──────────────┐ ┌──────────────────┐
│   Firestore      │ │   MariaDB    │ │   Redis          │
│   (Live Ops)     │ │   (Ledger)   │ │   (Cache/Geo)    │
│  ──────────────  │ │  ─────────   │ │  ─────────────   │
│ • Bus tickets    │ │ • Wallet     │ │ • OTP/session   │
│ • Trips/manifests│ │ • Ledger     │ │ • Geo-index     │
│ • User profiles  │ │ • Payouts    │ │ • Rate limits   │
│ • Boxo sessions  │ │ • Sub-agent  │ │ • Cart/geo      │
│ • Realtime       │ │   comm       │ │                 │
└──────────────────┘ └──────────────┘ └──────────────────┘
```

---

## 2. Core Fintech — EataPay (Wallet & Payments)

### 2.1 Wallet Architecture
- **Auto-provisioned on signup:** `wallets/{uid}` with `walletId: "WLT-EL-XXXXXX"`
- **Directory entry:** `wallet_directory/{walletId}` for O(1) lookup
- **Multi-currency subwallets:** `users/{uid}/subwallets/{currency}` (XAF, USD, EUR, etc.)
- **Balance storage:** Integer minor units (XAF cents) — never float

### 2.2 Safe PIN Vault (AES-256-GCM + PBKDF2-SHA256)
- **Collection:** `users/{uid}/security/credentials`
- **Document:** `pin` — encrypted with user-derived key (PBKDF2, 100k iterations)
- **Biometric fallback:** Secure enclave (iOS) / Keystore (Android) via `expo-local-authentication`
- **Lockout:** 3 failed attempts → 30s exponential backoff

### 2.3 Payment Flows
- **In-app P2P:** Instant, free, XAF-only (wallet-to-wallet)
- **External payouts:** Mobile Money (MTN MoMo / Orange Money) via provider APIs
- **Cross-border FX:** Quote → Lock (30s) → Execute → Settle
  - Quote: `GET /api/payments/quote` (authenticated, rate-limited 30/min)
  - Initiate: Recomputes fee/total server-side (never trusts client values)
  - Pending resume: `localStorage` holds `{ref, paymentRequestId, ts}` (cleared on logout)

### 2.4 Deposits & Top-ups
- Mobile Money (MTN/Orange) → Wallet credit
- Bank transfer (manual review for > 500k XAF)
- Card (Stripe/Flutterwave) — web only

---

## 3. Bus Travel & Agency/Sub-Agent Network

### 3.1 Firestore Collections (System of Record for Bus Ops)
| Collection | Purpose | Key Fields |
|------------|---------|------------|
| `trips/{tripId}` | Scheduled departures | agencyId, origin, destination, departureAt, busNumber, busClass, totalSeats, bookedSeats[], pendingSeats[], occupancy, price, status |
| `bus/{ticketId}` | Individual tickets | tripId, agencyId, userId, bookedBy, bookedByRole, subAgentId, customerName, customerPhone, seatNumber, price, basePrice, fee, totalCharge, commission, paymentStatus, checkedIn, ticketCode, createdAt |
| `agencies/{agencyId}` | Bus operators | name, managerId, stations subcollection |
| `fleet/{agencyId}` | Vehicle pool | hub counters (bus75/bus65/bus50/bus30/bus18), assets subcollection |
| `agency_managers/{uid}` | Agency role membership | agencyId, role |
| `sub_agents/{uid}` | Sub-agent membership | managedAgencyId, stationName |
| `bus_manifests/{id}` | Trip manifests | tripId, agencyId, version, pdfChunks[], generatedAt, generatedBy |
| `bus_manifests/{id}/bus_manifest_items/{sha}` | Passenger rows | ticketId, seat, name, phone, amount, checkedIn |
| `bus_manifest_hashes/{sha}` | Idempotency lock | tripId + dataHash → manifestId |
| `bus_manifest_counters/{tripId}` | Version counter | monotonically increasing |

### 3.2 Postgres (Ledger Only — Staging Until Approved)
- Tables: `agencies`, `bus_branches`, `bus_trips`, `bus_tickets`, `bus_bookings`, `buses`, `bus_routes`, `activity_logs`
- RLS: `service_role` write-only; member-read for authenticated users
- Manifests: **Firestore only** (no Supabase dependency)

### 3.3 Sub-Agent Commission & Ticket Issuance
- Sub-agent sells ticket → `bookedByRole: 'sub_agent'`, `subAgentId` captured
- Commission snapshot stored on ticket at booking time
- Sub-agent sees **full passenger list** for boarding; **amounts/payment methods ONLY for tickets they sold** (enforced in `src/lib/manifests/policy.ts: SUBAGENT_SEES_OWN_AMOUNTS_ONLY = true`)

### 3.4 Trip Manifests (Firestore-Backed)
- **Generate:** `POST /api/bus/trips/[tripId]/manifest` → creates `bus_manifests/{id}` + items subcollection + PDF chunks
- **PDF:** Split into `<1 MiB` chunks (`bus_manifests/{id}/pdf_chunks/{idx}`), reassembled byte-identical on download
- **Download:** `GET /api/bus/manifests/[id]/file?t=<hmac>` (120s signed capability)
- **Verify:** Public `/verify/manifest/[id]` (totals only, no PII)
- **Rollout:** `BUS_MANIFESTS_AGENCY_IDS` (comma-separated agency IDs; `*` = all, empty = off). Master override: `BUS_MANIFESTS_ENABLED=false`

### 3.5 Branded Ticket Emails & QR
- **Renderer:** `src/lib/mail/ticketEmail.ts` → `{subject, html, text}` (EN/FR, 600px, #DC2626 brand)
- **QR Token:** `eyt1.<payload>.<sig>` (HMAC-SHA256, payload=`{b:bookingId,e:exp}`, 30-day TTL, secret `TICKET_QR_SECRET`)
- **Validation:** `POST /api/agency/validate-ticket` accepts `eyt1.` tokens → pure `decideTicketValidation` (agency scope, station lock, trip match, duplicate boarding 409, payment status)
- **Reminder Scheduler:** `GET|POST /api/cron/bus-reminders` (daily 03:00 UTC, Vercel cron) scans trips departing in 24–36h, idempotent via `reminderSentAt`

---

## 4. Boxo Mini-Apps Integration (Firebase-Backed)

### 4.1 Mini-App Registry
- **Collection:** `boxo_apps/{appId}` (admin-managed via `/api/admin/boxo/miniapps`)
- **Fields:** `appId`, `name`, `description`, `iconUrl`, `categories[]`, `status` (active/inactive/maintenance), `deepLinkTemplate`, `supportedCurrencies[]`, `createdAt`, `updatedAt`

### 4.2 User-Scoped Boxo Data (Under `users/{uid}`)
| Subcollection | Purpose | Key Fields |
|---------------|---------|------------|
| `boxo_sessions/{sessionId}` | Active Boxo sessions | `appId`, `hostAppUserId`, `tokens{access,refresh}`, `expiresAt`, `createdAt` |
| `redemptions/{redemptionId}` | Gift card / voucher redemptions | `appId`, `productId`, `code`, `value`, `currency`, `status`, `redeemedAt` |
| `esims/{esimId}` | eSIM profiles | `appId`, `iccid`, `qrCodeUrl`, `activationCode`, `dataPlan`, `status`, `activatedAt`, `expiresAt` |
| `giftcards/{giftcardId}` | Gift card purchases | `appId`, `brand`, `denomination`, `currency`, `code`, `status`, `purchasedAt`, `redeemedAt` |
| `game_topups/{topupId}` | Game currency top-ups | `appId`, `gameId`, `serverId`, `username`, `amount`, `currency`, `status`, `completedAt` |

### 4.3 Boxo API Flow
1. **Connect:** `POST /api/boxo/connect` → Boxo OAuth → store tokens in `boxo_sessions`
2. **Order Intent:** `POST /api/boxo/order-intents` → create payment intent → `FirestoreBoxoOrderStore`
3. **Payment:** `POST /api/boxo/order-payments` → Boxo creates payment URL → user pays → webhook
4. **Fulfillment:** Boxo webhook → store result in appropriate subcollection (`esims`, `giftcards`, `game_topups`)
5. **Email Events:** `BOXO_ORDER_CREATED`, `BOXO_PAYMENT_SUCCESSFUL`, `BOXO_PAYMENT_FAILED`, `BOXO_FULFILLMENT_SUCCESSFUL`, `BOXO_FULFILLMENT_FAILED`, `BOXO_ADMIN_ALERT`

### 4.4 Email Provider Abstraction
- **Interface:** `src/lib/email/provider.ts` → `EmailProvider` (send, verify, webhook)
- **Providers:** Resend (default) / Mailgun (EU/US)
- **Config:** `EMAIL_PROVIDER=resend|mailgun` (zero code change)
- **Idempotency:** `email_deliveries` collection with `idempotencyKey` (e.g., `boxo-payment-success:<order_id>`)
- **Retry:** Exponential backoff (500ms, 1s, 2s) → `DEAD_LETTER` after `EMAIL_MAX_RETRIES` (default 3)

---

## 5. Hotel Booking / Realtor Module — PENDING

> **Status:** Marked **Pending / Coming Soon** until standalone Realtor app architecture is finalized.

### 5.1 Hotel Booking (Active)
- **Collections:** `hotels/{hotelId}`, `hotel_bookings/{bookingId}`, `hotel_reviews/{reviewId}`
- **Admin:** `/admin/hotels/*` (properties, bookings, payouts, reviews)
- **Customer:** `/hotels`, `/hotel/[id]`, `/hotel/availability`
- **Wallet Integration:** XAF payments, commission split on booking

### 5.2 Realtor Listings (PENDING)
- **Collections (Schema Defined, Not Live):** `realtor_listings/{listingId}`, `realtor_inquiries/{inquiryId}`, `realtor_viewings/{viewingId}`
- **Admin:** `/admin/realtors/*` (placeholder)
- **Customer:** `/realtor` portal (invite-only, not self-signup)
- **Mobile:** Not implemented
- **Blocker:** Requires separate Realtor app architecture (MLS integration, CRM, document signing)

### 5.3 Module Gate
- Feature flag: `HOTEL_MODULE_ENABLED` (default ON for hotels)
- `REALTOR_MODULE_ENABLED` (default OFF, requires approval)
- Admin module toggle: `admin/settings/modules`

---

## 6. Active Super-App Verticals

### 6.1 eSIM & Data (Boxo Mini-App)
- **Web:** `/esim`, `/esim/[planId]`
- **Mobile:** `services/esim` (via Boxo)
- **Providers:** Airalo, Truphone, local MNOs via Boxo
- **Data Flow:** Purchase → `users/{uid}/esims/{esimId}` → QR delivery → activation webhook

### 6.2 Gift Cards (Boxo Mini-App)
- **Web:** `/gift-cards`, `/gift-cards/[brand]`
- **Mobile:** `services/giftcards` (via Boxo)
- **Brands:** Netflix, Steam, Xbox, PlayStation, Google Play, Apple, Amazon, Spotify, etc.
- **Data Flow:** Purchase → `users/{uid}/giftcards/{giftcardId}` → code delivery → Boxo redemption (Boxo mini-app)

### 6.3 Games & Top-Ups (Boxo Mini-App)
- **Web:** `/games`, `/games/[gameId]/topup`
- **Mobile:** `services/games` (via Boxo)
- **Titles:** Mobile legends, Free Fire, PUBG, Roblox, etc.
- **Data Flow:** Top-up → `users/{uid}/game_topups/{topupId}` → serverId/username validation → fulfillment webhook

### 6.4 Boxo Mini-App Shell
- **Web:** `/boxo/[appId]` (iframe + postMessage bridge)
- **Mobile:** `app/(tabs)/boxo` (Expo WebView + injected bridge)
- **Bridge:** `window.boxoBridge` (token exchange, navigation, payment, close)

---

## 7. Deprecated Verticals (Removed)

The following verticals have been **fully removed** from the codebase:

| Vertical | Collections Removed | Routes Removed | Admin Pages Removed |
|----------|---------------------|----------------|---------------------|
| **Rides** | `rides`, `drivers` (legacy) | `/rides`, `/ride/[id]`, `/track/[rideId]` | `/admin/management/rides`, `/admin/settings/rides` |
| **Parcels** | `parcels` | `/parcel`, `/track/[parcelId]` | `/admin/management/parcels`, `/admin/settings/parcels` |
| **Food Orders** | `food_orders`, `restaurants` | `/food`, `/food/[restaurantId]`, `/user/services/food` | `/admin/management/food-orders`, `/admin/food/categories` |

---

## 7b. Legacy Verticals (Maintained)

The following verticals are **retained** as legacy/active services with full customer, provider, and admin support:

| Vertical | Collections | Routes | Admin Pages | Status |
|----------|-------------|--------|-------------|--------|
| **Hotel Booking** | `hotels`, `hotel_bookings`, `hotel_reviews`, `hotel_reviews` | `/hotels`, `/hotel/[id]`, `/hotel/availability`, `/hotel/dashboard` | `/admin/hotels/*` | **Active** |
| **Handyman Jobs** | `handyman_jobs`, `handymen` | `/handyman`, `/handyman/mission/[jobId]`, `/user/services/handyman` | `/admin/management/handyman-jobs`, `/admin/management/handymen` | **Legacy/Active** |
| **Nanny/Maid Jobs** | `nanny_jobs`, `nannies`, `maids` | `/nanny`, `/nanny/mission/[missionId]`, `/user/services/nanny` | `/admin/management/nanny-jobs`, `/admin/management/nanny` | **Legacy/Active** |

**Note:** The `maid` role is canonicalized to `nanny` in `src/lib/auth/role-canonical.ts` and shares the nanny admin/management pages.

---

## 8. Authentication & Authorization

### 8.1 Auth Flow (Role-Aware)
- **Provider:** Firebase Auth (email/password, phone/WhatsApp OTP)
- **Session:** HttpOnly cookie `__eatalyft_session` (minted by `POST /api/auth/session`); each new session is registered in Firestore `user_sessions/{sessionId}` with uid, canonical role and active/revoked status.
- **Role Resolution:** Firebase custom claims + Firestore `admins/{uid}` for staff and `users/{uid}` for non-staff; client-supplied role values cannot grant staff access.
- **Session Verification:** `GET /api/auth/me` and web RBAC validate the signed session against Firestore profile status/role. Missing optional metadata on legacy session records does not invalidate a verified JWT; explicit revocation or identity mismatch does.
- **Runtime Authority:** Authentication, session verification and role resolution do not depend on Supabase or MariaDB.
- **Signup → Login Fix:** Shared `RoleAuthShell` + `getPostSignupDestination` prevents redirect loops

### 8.2 Role Matrix
| Role | Login | Signup | Access | Dashboard |
|------|-------|--------|--------|-----------|
| customer | `/user/login` | `/user/signup` | self (WhatsApp OTP) | `/user/dashboard` |
| vendor/shop | `/vendor/login` | `/vendor/signup` | self | `/vendor/dashboard` |
| hotel | `/hotel/login` | `/hotel/signup` | self | `/hotel/dashboard` |
| agency/bus | `/agency/login` | `/agency/signup` | self | `/agency/dashboard` |
| station | `/station/login` | none (invite) | agency creates | `/station/dashboard` |
| dispatch | `/dispatch/login` | none (invite) | agency creates | `/dispatch/dashboard` |
| driver | `/driver/login` | `/driver/signup` | self (docs) | `/driver/pending` |
| agent | `/agent/login` | `/agent/signup` | self | `/agent/pending` |
| admin | `/admin/login` | none (invite) | invite-only | `/admin/dashboard` |
| ledger | `/ledger/login` | none (invite) | invite-only | `/ledger/dashboard` |
| realtor | `/realtor/login` | none (invite) | invite-only | `/realtor/dashboard` [PENDING] |

### 8.3 Firestore Security Rules
- **Bus tickets:** Owner + agency staff + sub-agent (own tickets only)
- **Wallets:** Owner only (admin bypass via custom claim)
- **Boxo sessions:** Owner only
- **Manifests:** Agency owner + sub-agent (own agency) + admin
- **Sub-agent update:** Owner can reassign between owned agencies; admins anywhere; **blocks self-move**

---

## 9. Data Flow Summary

### 9.1 Wallet Top-Up (Mobile Money)
```
User → Mobile App → POST /api/payments/deposit
    → Provider (MTN/Orange) → Webhook → Wallet credit
    → Email: DEPOSIT_SUCCESSFUL
```

### 9.2 Bus Ticket Booking
```
User → Web/Mobile → POST /api/bus/book-trip
    → Firestore TXN: trip (decrement seats) + bus ticket (create)
    → Wallet debit / Mobile Money payment
    → Email: BUS_TICKET_BOOKED (branded, QR token)
    → Realtime: trip occupancy update
```

### 9.3 Boxo Mini-App Purchase
```
User → Boxo Mini-App → POST /api/boxo/order-intents
    → Boxo OAuth (connect) → Payment URL
    → User pays → Boxo webhook → FirestoreBoxoOrderStore
    → Fulfillment webhook → users/{uid}/esims|giftcards|game_topups
    → Email: BOXO_FULFILLMENT_SUCCESSFUL
```

### 9.4 Trip Manifest Generation
```
Agency/Station → POST /api/bus/trips/[tripId]/manifest
    → Firestore TXN: manifest + items + pdf_chunks + hash lock + counter
    → PDF (Poppins embedded via pdf-lib + fontkit)
    → Download: 120s HMAC capability token
    → Audit: bus_manifest_downloads
```

---

## 10. Infrastructure & Deployment

### 10.1 Web (Vercel)
- **Build:** `npm run build` (Next.js 15, output: standalone)
- **Memory:** `--max-old-space-size=4096` (Vercel OOM fix)
- **Ignores:** `vercel.json` `ignoreCommand` builds `main` + `feat/bus-trip-manifests` (remove before merge)
- **Crons:** `vercel.json` → `/api/cron/bus-reminders` (daily 03:00 UTC)
- **Env Scopes:** Production / Preview (separate `BUS_MANIFESTS_AGENCY_IDS`)

### 10.2 Mobile (Expo / EAS)
- **Build:** `eas build --platform ios|android`
- **Updates:** `expo publish` (OTA)
- **Scheme:** `eatalyft://`
- **Permissions:** Camera (QR scan, KYC), Location (bus tracking), Biometric

### 10.3 Firebase
- **Project:** `studio-5970129460-290fb`
- **Emulators:** `firebase.json` (Auth, Firestore, Functions)
- **Rules Deploy:** `npx firebase deploy --only firestore:rules --project studio-5970129460-290fb`
- **Database ID:** `FIREBASE_DATABASE_ID` (unset = `(default)`, verbatim otherwise)

### 10.4 MariaDB (Ledger)
- **Host:** `DB_HOST` (staging: Supabase pg, prod: dedicated)
- **Migrations:** `supabase/migrations/` (20261002 → 20261005 → 20261009 → 20261011 → 20261012)
- **Order Check:** `scripts/migration-order-check.mjs`
- **Clean DB Test:** `supabase/checks/clean_db_test.sh` (Docker postgres:16)

### 10.5 Redis
- **TLS:** `REDIS_TLS=true` or `rediss://`
- **TTL Policy:** `safeSetJSON` rejects TTL-less writes (except `:cod:*`, `:geo:index`)
- **Families:** OTP/session/cart/geo (TTL-bounded)

---

## 11. Testing & Quality Gates

### 11.1 CI Pipeline (`.github/workflows/check.yml`)
- **TypeScript:** `npx tsc --noEmit` (0 errors)
- **Unit Tests:** `npm test` (289/289 pass)
- **Link Check:** `npm run check:links` (0 broken)
- **Build:** `npm run build` (success)

### 11.2 Manifests CI (`.github/workflows/manifests-ci.yml`)
- **Rules:** Java + Firestore emulator (`npm run test:rules`)
- **DB:** `RUN_RLS=1` clean-DB + RLS matrix
- **E2E:** Preview deployment + Playwright (10min timeout)

### 11.3 Role Walk Harness
- **Script:** `scripts/role-walk.mjs` (Playwright)
- **Roles:** All 14 roles at 360/768/1280px
- **Checks:** Console errors, failed requests, 4xx/5xx, axe violations, double-panel detection, back/forward/reload
- **Output:** `role-walk-report/` (gitignored)

### 11.4 Firestore Rules Emulator Tests
- **Command:** `npm run test:rules`
- **Suite:** `tests/rules/firestore.rules.test.ts` (via `@firebase/rules-unit-testing`)
- **Assertions:** Manifest paths denied, tickets not world-readable, no self-role-grant, cross-agency isolation

---

## 12. Key Configuration Files

| File | Purpose |
|------|---------|
| `architecture.md` | This document (canonical architecture) |
| `vercel.json` | Vercel build config, crons, ignore command |
| `firebase.json` | Firebase hosting, emulators, rules |
| `package.json` | Scripts: `build`, `test`, `lint`, `typecheck`, `verify:release` |
| `tsconfig.json` | Path aliases (`@shared/*`, `@theme/*`, `shared/*`) |
| `firebase.rules` | Firestore security rules |
| `.env.example` | Required environment variables |
| `scripts/role-walk.mjs` | Playwright role walk harness |
| `scripts/migration-order-check.mjs` | Postgres migration order validator |
| `supabase/migrations/*.sql` | Postgres schema migrations |

---

## 13. Environment Variables (Required)

```bash
# Firebase
FIREBASE_API_KEY=
FIREBASE_AUTH_DOMAIN=
FIREBASE_PROJECT_ID=studio-5970129460-290fb
FIREBASE_STORAGE_BUCKET=
FIREBASE_MESSAGING_SENDER_ID=
FIREBASE_APP_ID=
FIREBASE_DATABASE_URL=
FIREBASE_DATABASE_ID=  # optional, unset = (default)
FIREBASE_SERVICE_ACCOUNT_KEY=  # base64 encoded JSON

# MariaDB (Ledger)
DATABASE_URL=postgresql://user:pass@host:5432/db

# Redis
REDIS_URL=redis://localhost:6379
REDIS_TLS=false

# Mobile Money
MTN_API_KEY=
MTN_API_SECRET=
MTN_ENV=sandbox|production
ORANGE_API_KEY=
ORANGE_API_SECRET=
ORANGE_ENV=sandbox|production

# Boxo
BOXO_CLIENT_ID=
BOXO_CLIENT_SECRET=
BOXO_BASE_URL=https://api.boxo.com
BOXO_WEBHOOK_SECRET=

# Email
EMAIL_PROVIDER=resend|mailgun
RESEND_API_KEY=
MAILGUN_API_KEY=
MAILGUN_DOMAIN=
MAILGUN_BASE_URL=https://api.mailgun.net
EMAIL_FROM=noreply@eatalyft.com
EMAIL_REPLY_TO=support@eatalyft.com

# Payments
JWT_SECRET=
JWT_REFRESH_SECRET=
SESSION_JWT_SECRET=
TICKET_QR_SECRET=
MANIFEST_PDF_SECRET=
CRON_SECRET=
BUS_MANIFESTS_ENABLED=false
BUS_MANIFESTS_AGENCY_IDS=*

# KYC
DIDIT_API_KEY=
DIDIT_WORKFLOW_ID=

# Monitoring
SENTRY_DSN=
POSTHOG_KEY=
```

---

## 14. Rollback Procedures

| Component | Rollback Action |
|-----------|-----------------|
| **Bus Manifests** | Set `BUS_MANIFESTS_ENABLED=false` or narrow `BUS_MANIFESTS_AGENCY_IDS`; redeploy |
| **Firestore Rules** | `npx firebase deploy --only firestore:rules --project <id>` (previous version) |
| **Postgres Migration** | Run reverse migration (`supabase/migrations/*_reverse.sql`) |
| **Vercel Deploy** | `vercel rollback <deployment-id>` or promote previous preview |
| **Mobile OTA** | `eas update:rollback --branch production` |

---

## 15. Future Work (Tracked Follow-ups)

1. **Realtor App Architecture** — Separate repo, MLS integration, CRM, e-signing
2. **Tablet Rail + Dark Desktop Sidebar** — `DashboardShell` variants (Part 1, `feat/premium-dashboard`)
3. **Offline Asymmetric QR Validation** — Devices hold public key only
4. **Admin Ads UI** — Promo audience controls, `promo_ads` collection
5. **Retire Legacy S3 Logo Fallback** — Use `POST /api/agency/logo` exclusively
6. **Redis TLS Human Check** — Dashboard Security section verification
7. **Real Inbox Email Tests** — Gmail/Outlook/Apple Mail, SPF/DKIM/DMARC
8. **Manifest Retention Purge** — 12-month default (confirm before building)

---

*This document is the single source of truth for EataLyft v2 architecture. All implementation decisions must align with this specification.*