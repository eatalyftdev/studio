# EataLyft Customer App — Phase 2 Foundation Record

**Repository:** `eatalyftdev/studio`  
**Branch:** `feat/customer-mobile-phase2-foundation`  
**Base:** Phase 1 PR #30 (not merged)  
**Scope:** Expo application foundation and authenticated navigation.

## Delivered

### Protected-route continuity

The root Expo Router guard now captures the requested protected pathname before redirecting an unauthenticated user to sign-in. After Firebase reports an authenticated user, the app returns to that pending destination instead of always forcing the home tab.

Public onboarding and signup routes remain available while signed out. The guard is navigation behaviour only; API authorization and Firestore security rules remain authoritative.

### Verification commands

The customer package now exposes:

- `npm run typecheck` — runs the strict TypeScript project check with `tsc --noEmit`.
- `npm run expo:doctor` — runs Expo Doctor to check SDK/dependency/configuration compatibility.

No runtime dependency was added or upgraded. The declared Expo, React Native and React versions remain unchanged.

## Existing foundation retained

- Expo Router remains the navigation system.
- Firebase JS SDK Auth remains the session observed by the root auth listener.
- Existing API calls continue to obtain Firebase ID tokens through the shared API client.
- Existing Firebase project and Android application ID are unchanged.
- Existing Firebase rules, indexes, booking APIs, wallet ledgers and payment code were not modified.

## Explicitly not claimed complete

This phase does not certify authentication or account workflows as fully tested. A physical Android build and staging credentials are required to verify registration, login, token refresh, logout, session restoration and protected-route behaviour end to end.

It also does not implement server-side booking idempotency or appointment creation, nor does it certify ticket QR validation. Those are separate backend/booking workstreams and must be handled against their existing API contracts and security rules, not approximated in the mobile client.

## Validation status

- [x] Source-level review of the root navigation/auth boundary.
- [x] Protected-route destination preservation implemented.
- [x] TypeScript verification script added.
- [x] Expo Doctor command added.
- [x] No dependency changes.
- [ ] Run `npm ci` and `npm run typecheck` in a provisioned checkout.
- [ ] Run `npm run expo:doctor` with the installed SDK/toolchain.
- [ ] Exercise auth workflows against staging on Android.
- [ ] Produce and install an Android preview build.

**Phase 2 foundation changes are committed for review; runtime verification remains outstanding.**
