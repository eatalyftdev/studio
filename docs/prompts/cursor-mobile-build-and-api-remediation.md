# Cursor Master Prompt — EataLyft Mobile Build + API Contract Remediation

You are working in the existing private repository `eatalyftdev/studio`. This is a production engineering task. You must inspect the current checkout and make changes in the existing codebase. Do not create a second Expo project, do not scaffold a replacement app, do not replace the existing Expo Router, and do not invent backend endpoints or successful provider responses.

## 0. Mandatory operating rules

1. Start by confirming the current branch, clean/dirty worktree, latest `main`, and the exact current state of PR #25. Do not overwrite uncommitted user work.
2. The customer app already exists at `mobile/customer`. Keep using it. Shared client code is under `mobile/shared`.
3. The supplied Stitch design pack is the visual source of truth. Inspect the actual extracted design files, design tokens, reference screens and image assets before editing UI. Reproduce the supplied screens faithfully; do not reinterpret the design into a different visual system. If a required screen is not represented, design it using the same token system and nearest supplied reference.
4. Preserve working business logic and existing route structure unless a documented migration requires a controlled change. Do not remove routes or features just to make builds pass.
5. Do not commit secrets, Firebase service-account JSON, Mapbox tokens, Boxo credentials, Maviance keys, Didit keys, signing credentials or production environment values. Add only documented environment-variable names and safe example placeholders.
6. Never fabricate successful payments, wallet balances, KYC status, tickets, notifications, FX quotes, provider orders or trip availability. Display real backend states: pending, processing, completed, failed, reversed, cancelled and expired as applicable.
7. Every money mutation must be server-authoritative, idempotent, replay-safe, auditable and tested. Never trust client balance, fee, role, provider callback or payment success.
8. No destructive migration, balance rewrite, collection rename or PR merge without explicit evidence, migration plan, tests and owner approval.
9. Work in small, reviewable commits on a feature branch targeting `main`. Keep a detailed change log. Never claim a test passed unless it was actually executed and its output recorded.

## 1. Architecture authority

- Firebase project ID: `eatalyft-d0038`.
- Firebase Auth is the sole identity/session authority for the mobile app. The client obtains Firebase ID tokens from the Firebase JS SDK and sends `Authorization: Bearer <Firebase ID token>` to authenticated APIs.
- Firebase/Firestore is the primary application data backend and source of truth.
- Vercel hosts the web application.
- MariaDB is optional backup/future migration destination only; it must not remain a runtime dependency or source of truth for the mobile identity, role, wallet, booking or financial APIs. Audit and remove MariaDB runtime dependencies from mobile-facing v2 auth/profile/session flows using a safe Firebase-first migration.
- Redis already exists. Audit its current use before replacing or introducing alternatives.
- Web monitoring already uses Sentry and PostHog. Mobile must integrate Sentry and Firebase Crashlytics where supported by the Expo native build; PostHog mobile analytics must not capture secrets or sensitive financial data.
- Keep the current app ID `cm.eatalyft.customer`, scheme `eatalyft`, Expo SDK 58 / React Native 0.88.2 / React 19.3 stack, unless actual dependency compatibility checks prove a required adjustment.

### Canonical identity and role model

One Firebase UID per person. A user may have multiple service roles; do not create separate identities for each role. Use canonical records:
```
users/{uid}
agency_memberships/{uid}
customer_profiles/{uid}
handyman_profiles/{uid}
provider_profiles/{uid}
```
Resolve roles and scopes server-side. Never accept a role, agency ID, branch ID or terminal ID from the client without verifying it against the authenticated UID and canonical membership.

### Financial domains

Target domains:
```
customer_wallets/{uid}/accounts/{currency}
agency_wallets/{agencyId}
handyman_wallets/{providerId}
provider_wallets/{providerId}
platform_wallets/{platformAccountId}
financial_ledger/{entryId}
financial_idempotency/{key}
```
Do not blindly migrate `wallets/{superAdminUid}` into platform treasury. First audit purpose, balance, currency, pending operations, ledger, settlements and ownership. Create a reconciled opening-balance posting with legacy reference and preserve the old record read-only for audit. Keep provider earnings separate from platform revenue.

All postings must be immutable double-entry records in a Firestore transaction (or a carefully designed durable workflow where a single transaction cannot cover the lifecycle). Enforce currency isolation and correct minor-unit precision. No negative available balance. Webhooks must be signature-verified, idempotent and replay-safe.

## 2. Phase 0 — Baseline inventory before coding

Create a baseline report from the actual current source. For every mobile wrapper and API endpoint, record:
- file path and exported function;
- HTTP method and route;
- auth mechanism and required role/scope;
- request schema and validation;
- response schema and status codes;
- Firestore collections/documents touched;
- idempotency behavior for mutations;
- tests present and tests executed;
- classification: Implemented, Mismatched, Missing, Security correction or Not verified.

Audit at least:
- `mobile/shared/api.ts`, `mobile/shared/firebase.ts`, auth/session modules, wallet modules, bus modules, Boxo, Maviance, KYC, notification and profile/settings wrappers;
- matching `src/app/api/**/route.ts` files;
- Firestore rules, indexes, security helpers, wallet/ledger helpers and webhook handlers.

Do not infer route implementation from wrapper names. Do not infer correct behavior from the endpoint inventory. Include exact source references and evidence.

## 3. Phase 1 — Authentication and PIN security

### Firebase-only auth

- Make Firebase JS SDK Auth the only mobile session authority.
- On login, authenticate through Firebase Auth, obtain ID token using `getIdToken()`, and send it as Bearer token.
- On token expiry, rely on Firebase SDK refresh behavior and retrieve a fresh ID token; do not use custom access/refresh JWTs for mobile API authorization.
- Signup must create/authenticate Firebase identity and provision the canonical Firestore user/profile safely. Ensure the app remains authenticated after successful registration and navigates to the correct onboarding/profile step.
- `/api/v2/auth/me` must verify Firebase ID token and read the canonical Firebase profile and role. Remove MariaDB session/profile dependencies from these mobile flows.
- Do not return or persist a second unrelated access/refresh token pair to mobile. If custom JWTs remain for a separate server-to-server integration, isolate and document them; they must not be accepted as mobile Firebase Bearer tokens.
- Audit legacy `/api/auth/session`, `/api/auth/refresh` and `/api/auth/logout` wrappers. Remove them from the mobile path or make their semantics explicitly Firebase-compatible. No ambiguous dual token authority.
- Add tests for expired/revoked ID tokens, disabled users, missing profiles, multiple roles, role selection, signup partial failure and session persistence.

### Safe PIN

- Server-side PBKDF2-SHA256 verifier is authoritative. Review `src/lib/security/safe-pin.ts` and `src/app/api/user/security/pin/route.ts`.
- Fix any regex/validation defect in PIN change and verify flows. Confirm failed-attempt lockout is atomic and cannot be bypassed by parallel requests.
- Audit every financial endpoint (bus, P2P, withdrawal, Boxo payment, FX if applicable) to ensure PIN is verified server-side in the same protected operation or by a short-lived, one-use server authorization challenge. A generic client-side boolean `valid: true` is not financial authorization.
- Remove the client-side SHA-256 PIN verifier in `mobile/shared/security.ts`. Search all call sites before changing exports. Replace local PIN setup/verification with authenticated server API calls. Never store plaintext PIN or a reusable client hash.
- Biometrics are local convenience to unlock the app. They are not proof of server-side financial authorization. Keep local biometric preferences in SecureStore only if useful; use the server PIN for financial mutations.
- Redact PINs and tokens from logs, analytics, crash reports and error messages.

## 4. Phase 2 — Bus data contract and canonical trip collection

Current source audit found public trip search, booking and settlement using `trips`, while the mobile/API specification describes `bus_trips`. Do not rename only the public route.

1. Trace every trip producer, admin editor, agency dashboard, station dashboard, public API, mobile Firestore listener, booking route, settlement helper, manifest generator, scheduled task, security rule and index.
2. Choose one canonical collection. Prefer the intended shared bus-trip source `bus_trips` if all producers and consumers can be migrated safely. If the existing `trips` collection must remain canonical for compatibility, formally amend the contract and prove all clients use it. There must be exactly one source of truth.
3. If migrating, implement a versioned, repeatable, idempotent migration with validation and rollback plan. Do not dual-write indefinitely. Include document IDs, seat arrays, agency/branch/terminal attribution, route fields, fare fields, dates and status.
4. Update all readers/writers/listeners/rules/indexes and tests together.
5. Search results and trip detail must expose a stable schema: trip ID, origin/destination, exact terminal, departure/arrival timestamps, agency, bus class, bus number, seat inventory, fare, currency, amenities and status.
6. Never expose passenger data in public trip search.

## 5. Phase 3 — Bus booking, fare policy and settlement

### Central pricing

- Fixed platform fee is XAF 200 per ticket/seat, centrally configured by a server-owned, versioned policy. Agency receives 100% of configured base fare; platform receives XAF 200 per ticket.
- Persist immutable fare snapshot on booking/ticket: base fare, platform fee, total customer charge, agency allocation, platform allocation, currency, precision/amount-unit convention and policy version.
- Existing code uses XAF × 100 minor units in settlement helper (20,000 = XAF 200) while booking route also handles whole XAF values. Document and normalize through a single currency utility. Do not silently reinterpret existing stored numbers.
- Customer debit = base fare + platform fee; agency credit = base fare; platform credit = platform fee.
- Cash booking records the same allocation but must remain pending physical remittance/reconciliation. Do not credit spendable agency balance before cash reconciliation.
- Never derive the platform wallet from a super-admin user UID. Resolve a platform treasury account from validated finance configuration.

### Wallet settlement

- Migrate customer bus debit to `customer_wallets/{uid}/accounts/XAF`.
- Agency credit must use `agency_wallets/{agencyId}` consolidated across branches and terminals.
- Platform fee must credit `platform_wallets/{platformAccountId}`.
- Create balanced, immutable double-entry ledger postings for all allocations.
- Validate account status, currency, available balance, trip fare snapshot, agency assignment, seat hold ownership and ticket state server-side.
- Use a single transaction ID and idempotency claim. Replaying a request or provider callback must not post twice.
- Audit and reconcile existing customer/agency/super-admin wallet balances before migration. Do not create fake opening balances.

### Durable booking state machine

Implement explicit states such as:
`initiated → held → payment_pending → confirmed`, with terminal states `failed`, `expired`, `cancelled`, `reversed` as required.

- Require client `idempotencyKey` for booking creation.
- Store owner UID, key, normalized request hash, trip ID, seats, fare snapshot, booking ID and status.
- Same key + same request returns the same booking. Same key + different request returns conflict.
- Atomically reserve seats and create booking/tickets with expiry.
- A retry must resume the same booking, never create a duplicate.
- Settlement must verify the booking hold and convert it to confirmed in a safe state transition.
- Add a scheduled recovery/expiry job and reconciliation for abandoned holds and partial provider payments.
- Avoid a two-transaction gap that leaves charged customers without tickets or tickets without payment. Where full atomicity is impossible, implement durable outbox/recovery with compensating reversal.
- Keep QR token validation server-side and tickets immutable after issue except explicit status transitions.
- Mobile Money bus checkout must remain clearly unavailable until the real provider flow, webhook verification and reconciliation are implemented. Never fake success.

## 6. Phase 4 — Agency scope and manifests

Complete PR #25's stated gaps without weakening its security:
- canonical `agency_memberships/{uid}`;
- owner, branch manager and terminal agent scopes;
- branch and terminal CRUD with owner/admin authorization;
- branch manager can manage only own branch;
- terminal agent limited to assigned terminal(s);
- no personal wallets for terminal agents;
- branch/terminal scope validated against actual parent records, not nullable client values;
- consolidated agency wallet with branch/terminal reporting dimensions;
- cash remittance and reconciliation;
- fixed-fee digital/cash settlement reporting;
- threshold withdrawal request and approval;
- trip/manifest scoping and PDF acceptance;
- agent display name and signature rendering where supplied;
- Firestore rules deny-by-default and emulator tests.

A terminal-agent membership must not be created with an unvalidated null branch ID if the terminal belongs to a branch. Fail closed on missing or inconsistent parent relationships.

## 7. Phase 5 — Screen-by-screen Expo implementation from Stitch

Before UI changes:
- inspect Stitch ZIP contents and actual image references;
- build a screen inventory and route map from existing `mobile/customer`;
- map every screen to its API wrapper and loading/empty/error/success states;
- identify duplicate or conflicting routes and fix navigation without replacing Expo Router.

Reproduce supplied Stitch screens and design tokens:
- coastal teal palette and semantic light/dark palettes;
- Red Hat Display, Radio Canada Big and Red Hat Mono typography;
- spacing based on 4px/8px rhythm and 16px page margins;
- rounded cards and controls, restrained elevation;
- 100ms interaction and 220ms surface transitions;
- supplied image assets and exact visual hierarchy;
- liquid-fill splash animation before onboarding;
- preserve supplied light and dark variants.

Build and verify:
- splash/onboarding;
- login, registration, phone/OTP if in the supplied design, PIN setup/recovery, biometric unlock;
- dashboard and wallet;
- activity/history and transaction details;
- transfers;
- FX;
- bus search, trip detail, seat selection, checkout, ticket/QR;
- gift cards and Boxo;
- eSIM and services;
- handyman/nanny where represented;
- profile, settings, KYC and notifications.

UI acceptance:
- every screen works in light and dark modes; system-following mode is supported if the design specifies it;
- no hardcoded colours where semantic theme tokens exist;
- skeletons, empty states, safe errors and retry affordances;
- validation and accessibility labels;
- safe-area and keyboard handling;
- dynamic type/font scaling;
- reduced-motion respect;
- haptic feedback where appropriate;
- permissions requested only in context and denied gracefully;
- user-visible toast/inline feedback for validation, insufficient funds and processing errors;
- never show a fabricated success state;
- all screens use actual API data or clearly labeled unavailable states.

## 8. Phase 6 — Mapbox, location, push, analytics and monitoring

### Mapbox

- Inspect Expo SDK 58 compatibility and choose a maintained Mapbox React Native integration that supports the required native build.
- Do not assume `react-native-maps` is Mapbox.
- Implement map display, search/autocomplete, forward geocoding, reverse geocoding, selected-location pin, camera movement, permission denied state and fallback manual address entry.
- Keep location permission foreground-only unless a separately justified feature requires otherwise.
- Use environment variables for public token; configure Android/iOS native plugins and EAS development builds. Do not commit the token.
- Validate physical Android device build. Expo Go support must not be assumed for native Mapbox modules.

### Notifications and monitoring

- Register/revoke Expo push tokens through authenticated API.
- Verify notification ownership and token rotation.
- Integrate Sentry and Firebase Crashlytics with native EAS builds; verify actual test event arrival without exposing PII, PIN or tokens.
- Keep PostHog event capture privacy-safe; do not send raw phone/email, PIN, wallet balance or payment payload.
- Ensure correlation IDs propagate through API errors and diagnostics.

## 9. Phase 7 — API contract and test suite

Create contract tests that compare client request/response types with route schemas. For each endpoint test:
- auth required/anonymous;
- role and resource scope;
- malformed input and bounds;
- missing profile/resource;
- success response;
- provider pending/failed/reversed states;
- duplicate idempotency key;
- same key with conflicting payload;
- concurrency;
- Firestore transaction retry;
- sensitive-field redaction.

Critical tests:
- Firebase ID token accepted; custom JWT rejected on Firebase-only mobile endpoints.
- PIN is never stored or compared on client.
- three invalid PIN attempts trigger lockout under concurrent requests.
- customer cannot read agency/platform wallet.
- branch manager cannot access another branch.
- terminal agent cannot access another terminal.
- bus fare allocation balances exactly: customer debit = agency credit + platform credit.
- duplicate bus booking and webhook cannot double-debit/credit.
- expired hold releases seats.
- settlement retry is safe.
- public trips do not leak passenger records.
- currency accounts cannot cross-spend.
- no cash credit until reconciliation.

## 10. Phase 8 — Build and release validation

Run and record actual commands and results:
- package manager install using the repository lockfile;
- lint;
- TypeScript typecheck;
- unit tests;
- Firestore emulator rules and integration tests;
- API integration tests;
- Expo doctor / dependency compatibility;
- Android development build and install;
- Android preview build;
- smoke test for auth, dashboard, wallet, bus search, seat booking, ticket QR and notifications.
- iOS build validation when owner-provided credentials and native setup are available.

Do not claim production readiness if any critical test is skipped, any endpoint is Not verified, or provider credentials/native configuration are missing.

## 11. Required deliverables

Commit these artifacts:
1. `docs/audits/mobile-api-contract-audit.md` — endpoint-by-endpoint matrix with source evidence and classifications.
2. `docs/implementation/mobile-screen-api-matrix.md` — Stitch screen → route → API → loading/error/success states.
3. `docs/architecture/mobile-auth-and-token-contract.md` — Firebase-only token authority and session lifecycle.
4. `docs/architecture/financial-ledger-and-bus-settlement.md` — wallet domains, currency precision, immutable fee snapshot, booking state machine and migration/reconciliation.
5. `docs/runbooks/mobile-build-and-release.md` — environment variables, native build requirements, EAS commands and smoke-test steps.
6. Working source changes and automated tests.
7. `docs/audits/mobile-api-fix-audit.md` — before/after findings, exact changed files, commit SHAs, test command/output, remaining blockers and rollback notes.

At completion, report:
- files changed;
- routes implemented/fixed/removed;
- migration steps and whether executed;
- tests actually run and pass/fail;
- build results;
- known limitations;
- PR link and merge status.

## 12. Definition of done

The task is done only when:
- the existing app matches the supplied Stitch references across supported screens;
- all visible actions use real, verified APIs;
- Firebase is the sole mobile auth/session authority;
- server-side PIN controls every financial authorization;
- one canonical trip collection is used everywhere;
- customer/agency/platform settlement is balanced, atomic or durably recoverable, idempotent and reconciled;
- agency branch/terminal permissions are tested;
- Mapbox native integration builds and runs on a physical device;
- automated tests and Android build pass;
- fix audit documents evidence and remaining risks.

Do not stop after generating screens or compiling. Complete the integration, test the real flows and report truthfully.
