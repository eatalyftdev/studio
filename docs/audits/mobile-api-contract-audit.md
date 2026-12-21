# EataLyft Mobile API Contract Audit — Baseline

**Audit date:** 2026-12-21  
**Audited ref:** `main` (repository head observed during audit)  
**Repository:** `eatalyftdev/studio`  
**Scope:** Mobile API contract, bus booking/settlement, PIN handling, Expo native integration.  
**Status:** Initial source audit. This document is not a claim that fixes have been applied or tests have passed.

## Executive result

The mobile API inventory is useful as a target contract, but it is not yet a reliable implementation contract. Several current routes and wrappers disagree, and some financial flows still depend on legacy storage. The most serious issue is that the bus wallet settlement is not yet aligned with the agreed customer/agency/platform wallet domains.

PR #25 is open and marked draft. Its own description identifies unfinished agency financial workflows and missing emulator/E2E validation. Do not merge it on the basis of this audit.

## Evidence-based findings

| Area | Observed on main | Classification | Required correction |
|---|---|---|---|
| Bus customer/platform settlement | `src/lib/payments/firestore-bus-settlement.ts` reads and updates `wallets/{passengerUid}` and a super-admin `wallets/{uid}`; agency credit goes to `agency_wallets/{agencyUid}`. | Security/architecture correction | Replace legacy customer/platform mutations only after a reconciled migration plan and canonical account resolver exist. Never silently move balances. |
| Bus platform recipient | Settlement reads `platform_config/finance.superAdminUid`, then validates an `admins/{uid}` role and credits the user's legacy wallet. | Mismatched | Resolve a platform wallet/account ID from server-owned finance configuration. Super-admin identity must not be the treasury account. |
| Bus pricing | `src/app/api/bus/book-trip/route.ts` hardcodes XAF 200 per seat; settlement defaults to 20,000 internal minor units. | Mismatched/configuration gap | Centralize a versioned pricing policy. Preserve legacy amount representation until a migration is explicitly tested. |
| Bus trip source | `src/app/api/public/trips/route.ts` reads `trips` for buses; booking and settlement also read `trips`. The mobile contract/inventory names `bus_trips`. | Contract mismatch | Establish one canonical collection and migrate every writer, reader, listener, index and ruleset consistently. Current runtime dependency is `trips`; do not switch one route in isolation. |
| Booking idempotency | Booking request body has no required idempotency key. The settlement helper claims by booking ID, after the booking/hold transaction has already created tickets. | Incomplete | Require a client key, persist a booking request claim, return the same booking on retry, and make hold/payment transitions recoverable. |
| Booking lifecycle | Ticket/seat hold creation and wallet settlement are separate Firestore transactions. | Reliability risk | Implement a durable state machine with hold expiry, settlement claim, recovery worker, compensation and reconciliation. |
| PIN client storage | `mobile/shared/security.ts` persists a client-side SHA-256 PIN verifier in SecureStore. | Security correction | Remove local PIN verifier as financial authority. Keep server PBKDF2 verification authoritative. Biometrics may unlock local UI only. Audit all call sites before removing compatibility exports. |
| Server PIN | `src/app/api/user/security/pin/route.ts` stores PBKDF2-SHA256 verifier and verifies it server-side. | Partial implementation | Test rate/lockout behavior and fix input-validation defects; audit all financial endpoints for consistent verification. |
| Authentication | `/api/v2/auth/login` and signup issue custom access/refresh JWTs after Firebase identity operations, and current code imports MariaDB session/profile functions. Mobile contract says authenticated APIs use Firebase ID tokens. | Conflicting token authority / architecture violation | Make Firebase Auth the sole mobile session authority. Remove mobile dependence on custom JWTs and MariaDB session runtime. Document token refresh and role/profile resolution. |
| Signup | v2 signup creates Firebase identity then provisions application profile via MariaDB helper. | Architecture mismatch | Provision identity/profile through Firebase-owned data path; ensure partial signup cleanup/recovery is durable. |
| Expo native map | `mobile/customer/package.json` includes `react-native-maps`, not a Mapbox native SDK. | Missing | Select Mapbox-compatible Expo SDK/native integration and confirm Expo SDK 58 plugin/prebuild/EAS support. Do not claim Mapbox is present. |
| API wrapper | `mobile/shared/api.ts` exposes legacy session/refresh calls and mobile biometric API methods that need route/contract verification. | Needs endpoint-by-endpoint audit | Verify every wrapper against a real route, method, schema, auth, status codes and response type. Remove or quarantine dead/legacy wrappers. |

## Important qualifications

1. The bus booking route currently uses `trips` as the live source. The target contract says `bus_trips`. The correct fix is a coordinated migration, not a one-line collection rename.
2. The settlement helper's 20,000 value represents XAF 200 under the currently observed XAF × 100 convention. Do not change stored values or currency precision without a migration and regression tests.
3. The client-side PIN hash is not a substitute for server PIN verification. Removing it requires checking every import/call site and migrating the setup flow to the authenticated server endpoint.
4. The existing v2 auth implementation still depends on MariaDB-backed profile/session helpers. This conflicts with the latest architecture decision that Firebase is the primary runtime backend and MariaDB is not a runtime dependency.
5. Mapbox credentials, EAS project linkage, Android/iOS native configuration and provider credentials must be supplied by the owner. Do not invent them or commit secrets.

## Required endpoint status model

For the full endpoint inventory, mark each endpoint exactly one of:
- **Implemented** — route exists and method, auth, request, response and behavior match the contract; tests pass.
- **Mismatched** — route exists but at least one contract dimension differs.
- **Missing** — no matching route or provider-backed operation exists.
- **Security correction** — route exists but has authorization, financial, data exposure, PIN, idempotency or validation defects.
- **Not verified** — source evidence or test coverage is insufficient.

Do not label an endpoint implemented merely because a client wrapper or specification entry exists.

## Release blockers

- [ ] Firebase-only mobile token authority, no MariaDB runtime dependency.
- [ ] Server-only PIN verification; remove client hash authority.
- [ ] Canonical bus trip collection across every reader/writer/listener/rule/index.
- [ ] Reconciled customer, agency and platform wallet migration.
- [ ] Atomic double-entry bus settlement with immutable fee-policy snapshot.
- [ ] Booking-level idempotency and durable hold/payment state machine.
- [ ] Firestore rules and emulator tests for customer/agency/platform boundaries.
- [ ] Endpoint-by-endpoint contract tests.
- [ ] Expo SDK 58 Mapbox native integration validated in development build.
- [ ] Mobile typecheck, lint, unit, integration, Android EAS build and smoke test.

## Related pull request

PR #25: https://github.com/eatalyftdev/studio/pull/25  
Current observed state: open, draft, 12 commits, 11 files changed; description explicitly lists unfinished agency wallet, cash reconciliation, fixed commission reporting, shared trip integration, notifications and tests.
