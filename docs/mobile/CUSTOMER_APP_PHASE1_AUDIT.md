# EataLyft Customer App — Phase 1 Repository Audit

**Date:** 2026-12-21  
**Repository:** `eatalyftdev/studio`  
**Audited branch:** `main` at `b76d50f8127867133620c961711592a1192030d6`  
**Implementation branch:** `feat/customer-mobile-phase1`  
**Scope:** Customer Expo app, design references, Firebase/Firestore integration, bus booking/payment boundaries and Android build configuration.

## 1. Audit result

The customer application already exists at `mobile/customer/`. It is not a greenfield project. The app has an Expo Router structure, a shared mobile service layer, Firebase client initialization, wallet screens, Boxo service discovery, bus search, seat selection, checkout, ticket display, profile and notifications.

The current package declares:
- Expo `^58.1.2`
- React Native `0.88.2`
- React `19.3.0`
- Expo Router `~58.0.35`
- TypeScript `~5.8.3`
- Firebase JS SDK `^10.12.0`
- Android package `cm.eatalyft.customer`

The app already contains a Stitch-derived token system at `mobile/customer/theme/tokens.ts`. The supplied design archive's Coastal Teal direction matches the repository's token palette. No dependency upgrade is justified by the Phase 1 audit.

## 2. Required specification discovery

The current recursive `main` tree does not contain a file named `AI specs.md`. The audit therefore used the maintained files that are present:
- `AGENTS.md`
- `ARCHITECTURE.md`
- `docs/architecture/RELEASE-AND-ENVIRONMENT-POLICY.md`
- `mobile/AUDIT.md`
- `mobile/customer/API_SPECS.md`
- `mobile/customer/BUILD_CONFIG.md`
- `firestore.rules`
- `firestore.indexes.json`
- `src/app/api/bus/book-trip/route.ts`
- `src/app/api/cron/bus-seat-hold-expiry/route.ts`
- `docs/payments/BUS-TICKET-SETTLEMENT-AND-NOTIFICATIONS.md`

The supplied Stitch archive contains the Coastal Teal design system and screen references for onboarding, login, dashboard, wallet, activity, services, bus trips, seat selection, ticket, payments and profile. The repository also contains corresponding Stitch source/reference assets under `design/stitch_fintech_super_app_ui/` and `mobile/eatalyft-design-pack/`.

## 3. Current mobile application inventory

| Area | Existing implementation | Audit status |
|---|---|---|
| Expo Router | Auth group, tab group and standalone feature routes | Present |
| Authentication | Email/password REST sign-in mirrored into Firebase JS SDK; UID equality check | Present; full workflow/device QA still required |
| Root route guard | Redirects signed-out users to login and signed-in users away from auth group | Present; server/rules remain authoritative |
| Home | Wallet summary, service shortcuts and Boxo service discovery | Present |
| Wallet | Balance and recent ledger history via shared API | Present |
| Bus search | Firestore query/subscription over `trips` | Present |
| Seat selection | Live `trips/{tripId}` subscription and `bookedSeats` / `pendingSeats` display | Present |
| Checkout | Backend booking API and Safe PIN entry | Present; fee preview corrected in this phase |
| Ticket | Live read from `bus/{ticketId}` and QR presentation | Present; full station validation QA outstanding |
| eSIM / gift cards / games | Boxo discovery and mini-app launch integration | Present; provider availability depends on backend configuration |
| Push notifications | Shared FCM token and notification routing | Present; native build/device verification outstanding |
| Android EAS | Development, preview and production profiles | Present; EAS project/native credentials must be verified |
| iOS | Shared app config and bundle identifier | Configured for future parity; not release-verified |

## 4. Firebase and Firestore findings

- Mobile Firebase client initialization is in `mobile/shared/firebase.ts`.
- Project ID is configured through `EXPO_PUBLIC_FIREBASE_PROJECT_ID`; the app example file names `eatalyft-d0038`.
- Customer trip reads use `trips/{tripId}`, the same operational collection used by the booking backend.
- The booking API writes ticket documents to `bus/{ticketId}`.
- Firestore rules permit trip reads and restrict trip writes to admins. Agency operational writes therefore need to continue through the authorized backend path; do not give the mobile client direct trip-write permissions.
- Ticket reads are scoped to the signed-in purchaser/booker, agency identity and admin roles. Ticket writes are denied to clients.
- Wallet reads are owner-scoped; wallet/ledger mutations are server-only.
- `agency_wallets/{agencyId}` is a distinct agency-owned financial record with server-only writes. The customer wallet must not be treated as an agency wallet.

No Firestore rules or indexes were changed in this phase.

## 5. Bus booking and financial findings

### Verified backend behaviour

The inspected `POST /api/bus/book-trip` endpoint:
- Verifies the Firebase ID token.
- Requires a valid server-verified Safe PIN.
- Reads the trip from `trips/{tripId}`.
- Checks `bookedSeats` and `pendingSeats` inside a Firestore transaction.
- Creates ticket records in `bus/{ticketId}`.
- Calculates a fixed 200 XAF platform fee per seat.
- Writes a pending hold with a five-minute `holdExpiresAt`.
- Invokes the wallet settlement service for wallet-funded bookings.
- Rejects `momopay` with HTTP 501 and `MOBILE_MONEY_CHECKOUT_NOT_CONFIGURED`.
- Runs email, WhatsApp and push confirmation work after booking processing.

The scheduled expiry endpoint checks pending ticket state and expiry before removing pending seats in a Firestore transaction. The current GitHub Actions scheduler workflow must remain enabled until a replacement is deployed and verified.

### Defect corrected in this phase

The mobile checkout previously read `system/settings/bus/config` and used a 500 XAF fallback fee in the UI. This was inconsistent with the current backend's fixed 200 XAF per-seat calculation. It also made the displayed total depend on client-visible configuration rather than the trip's current record.

The checkout now:
- Live-reads the selected `trips/{tripId}` document for the current base fare and trip status.
- Displays 200 XAF per selected seat as an estimate.
- Labels the total as an estimate and states that the backend recalculates it.
- Does not send a client fee or total to the booking endpoint.
- Blocks submission while trip pricing is loading, unavailable or invalid.
- Leaves payment settlement and final amounts to the backend.

### Outstanding booking integrity item

The inspected booking endpoint does not accept a client idempotency key. The mobile submit button prevents concurrent taps within the current screen, but that is not a substitute for server idempotency when a network response is lost after a booking commits. A server-side idempotency/reconciliation contract remains required before duplicate-request protection can be declared complete.

## 6. Build and configuration findings

- `app.json` contains Android package `cm.eatalyft.customer`.
- `app.config.js` resolves native Firebase file paths from `GOOGLE_SERVICES_JSON` and `GOOGLE_SERVICE_INFO_PLIST`.
- `eas.json` defines development, preview and production profiles. Preview produces an Android APK; production produces an Android App Bundle.
- EAS project ID is intentionally not hard-coded. Confirm the actual Expo project and owner before remote build.
- Native Firebase files and signing credentials are not committed.
- The customer package does not define dedicated `typecheck`, `lint` or `test` scripts in its current `package.json`. A shell/runtime build was not available through this repository inspection, so no TypeScript, lint, unit or Android build result is claimed here.

## 7. Security and product blockers

1. Server-side idempotency for bus booking is not verified/implemented at the inspected endpoint.
2. Mobile Money bus checkout is intentionally unavailable until the backend provider flow is configured and verified.
3. Native FCM requires a verified Android Firebase configuration and an installed build test.
4. EAS project linkage and Android signing configuration require owner-controlled credentials.
5. Full payment, booking/expiry race, QR station validation and ledger reconciliation tests still need staging execution.
6. WhatsApp notification code exists, but end-to-end message delivery and recipient verification require provider/template credentials and staging tests.
7. The repository's `AGENTS.md` and `ARCHITECTURE.md` contain legacy database-policy language that conflicts with the current project instruction in this task. This phase did not modify those architectural documents or introduce a MariaDB mobile runtime dependency. The Firebase-backed mobile flows were preserved.

## 8. Files changed in Phase 1

- `mobile/customer/app/bus/checkout.tsx` — removed stale 500 XAF configurable fallback; now reads current trip fare and displays the fixed 200 XAF per-seat fee as a non-authoritative estimate.
- `docs/mobile/MOBILE_BUILD_GUIDE.md` — added a guide grounded in current customer app code and configuration.
- `docs/mobile/CUSTOMER_APP_PHASE1_AUDIT.md` — this audit record.

No dependencies, Firestore collections, security rules, indexes, payment credentials or production configuration were changed.

## 9. Phase status

- [x] Phase 1 repository/source audit recorded.
- [x] Existing Expo dependency baseline verified; no dependency change.
- [x] Stitch visual direction cross-checked against existing tokens.
- [x] Customer checkout fee preview aligned with backend 200 XAF-per-seat policy.
- [x] Mobile build guide created.
- [ ] Run customer TypeScript/lint/test checks in a real checkout environment.
- [ ] Produce and install Android preview build.
- [ ] Complete remaining feature phases and staging acceptance tests.

**Phase 1 is documented, but the customer app is not declared release-ready.**
