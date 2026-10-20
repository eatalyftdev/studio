# Auth Redesign: Verification Report

Branch: `auth/role-auth-redesign`  
Last code commit covered: `3affbb65`  
Date: 2026-10-20

## Outcome

The signup-to-login failure is fixed for every role that signs up through the
Firebase path. Signup now establishes the HttpOnly session before navigating,
and the destination comes from the shared role policy instead of a hardcoded
login URL.

Roles that already had a working post-signup dashboard keep it. Only the two
portals that gate status today, delivery agent and driver, route to
`/<role>/pending`.

All changed authentication code type-checks, and the full unit suite passes
`532/532`.

## Root causes

| Failure | Cause | Fix |
|---|---|---|
| Signup landed on `/<role>/login` | Base signup pages called `router.push('/<role>/login')` even after a successful account creation | Every signup page mints a session, then uses `getPostSignupDestination` |
| Signup appeared to succeed, then login rejected the account | The signup page swallowed session-mint failures | Failures now show a localized toast and keep the user on signup |
| Claim-less signup resolved to `customer` | `/api/auth/session` Firestore fallback omitted `hotels`, `agents`, `bus_operators`, `realtors` | Canonical fallback list in `src/lib/auth/session-role-fallback.ts` |
| Role mismatch after reload | Client resolver had the same incomplete collection list | `src/lib/resolve-user-role.ts` now reads the same list |
| Valid session cleared on first load | Provider handled the initial `onAuthStateChanged(null)` before Firebase restored the session | Wait for `authStateReady()` before subscribing |
| Session re-check dropped the role | Provider re-minted tokens without the resolved role | Auto-mint carries the resolved role |
| Creator signup failed on write | Client-side profile creation hit Firestore rules | Creator profile is written by `/api/auth/signup` |
| Agency signup failed on write | Client created agency docs the rules deny | Agency, manager and fleet docs are written server-side |

## Role matrix

`PENDING_GATE_ROLES` currently contains `agent` and `driver`. Extending a status
gate to another portal requires changing that set and adding the matching
`/<role>/pending` route.

| Role | Login | Self signup | Destination after signup | Session path |
|---|---|---|---|---|
| Customer | `/user/login` | `/user/signup` | `/user/dashboard` | WhatsApp OTP flow |
| Vendor | `/vendor/login` | `/vendor/signup` | `/vendor/dashboard` | Firebase + session API |
| Driver | `/driver/login` | `/driver/signup` | `/driver/pending` | Firebase + session API |
| Delivery agent | `/agent/login` | `/agent/signup` | `/agent/pending` | Firebase + session API |
| Hotel | `/hotel/login` | `/hotel/signup` | `/hotel/dashboard` | Firebase + session API |
| Handyman | `/handyman/login` | `/handyman/signup` | `/handyman/dashboard` | Firebase + session API |
| Nanny / caregiver | `/nanny/login` | `/nanny/signup` | `/nanny/dashboard` | Firebase + session API |
| Creator | `/creator/login` | `/creator/signup` | `/creator/dashboard` | API signup, server profile |
| Agency / bus operator | `/agency/login` | `/agency/signup` | `/agency/dashboard` | API signup, server profile |
| Realtor / owner | `/realtor/login` | Invite-only | `/realtor/dashboard` | Existing account |

Admin, super admin, staff, dispatch, ledger and station remain invite-only.

## Runtime evidence

Emulator-backed browser flows were run against Auth `127.0.0.1:9099` and
Firestore `127.0.0.1:8080` with project `demo-eatalyft`.

| Role | Result |
|---|---|
| Vendor | Dashboard reached; reload keeps the session and HttpOnly cookie |
| Hotel | Dashboard reached; reload keeps the session |
| Agent | Pending page reached; reload keeps the session |
| Creator | Dashboard reached |
| Agency | Dashboard reached |
| Handyman | Dashboard reached; `firstName` crash fixed |
| Nanny | Dashboard reached; `firstName` crash fixed |

Every flow also proved the old behavior was reproducible before the fix: the
session API returned `403 ROLE_MISMATCH` and the page redirected to login.

Not browser-tested:

- Driver signup, because the legacy flow uploads documents to Supabase and this
  workspace has no Supabase credentials.
- Customer signup, because it sends a real WhatsApp OTP.

## Bilingual validation and errors

`src/lib/auth/signup-schemas.ts` defines one schema factory per signup role with
English and French messages. `src/lib/auth/auth-errors.ts` maps Firebase and API
errors to localized copy and never echoes a raw backend message.

All seven signup pages, the shared login form and `/forgot-password` use these
modules. Switching language clears stale validation and submit errors.
`tests/auth-validation.test.ts` covers message parity, password rules, Firebase
mapping and API mapping.

The shared loading label is localized as `auth_working` (`Working…` /
`Traitement…`).

## UI library decisions

The requested shadcn primitives were evaluated against the existing app:

- `field`, `input-group` and `input-otp` duplicate the accessible auth
  primitives already used by this redesign (`AuthInput`, `AuthSelect`,
  `PasswordRequirementsAlert`, `OtpStep`). Pulling unused copies would add code
  without changing behavior, so no CLI pull was kept.
- `sonner` duplicates the project-wide Radix toast system in
  `src/hooks/use-toast.ts` and `src/components/ui/toaster.tsx`. Migrating only
  auth would produce two toast systems.
- React Bits components were evaluated for the decorative hero and success
  states. The selected effect is implemented with CSS and Framer Motion already
  in the bundle, keeping the auth JS budget flat and avoiding a new animation
  dependency.

The visible result still uses shadcn's token system, Radix primitives and the
existing `components.json` aliases.

## Assets

`public/auth-assets/` contains the hero art, background art and state
illustrations. Provenance and licenses are recorded in
`docs/AuthAssets.md`. MIT and Commons Clause notices are preserved.

## Verification

| Check | Result |
|---|---|
| `tsc --noEmit` after clearing `.next/types` | Pass |
| `npm run test:unit` | `532/532` pass |
| Targeted auth tests | `18/18` pass |
| Runtime flows | Vendor, hotel, agent, creator, agency, handyman, nanny pass |
| Production build | Gated by the Sentry source-map guard; run in an environment with `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` |

The production build was not rerun after the last documentation/localization
commits because the guard intentionally fails when upload credentials are absent.
The prior full build on this branch exited `0`; type checking and unit tests were
rerun after every subsequent code change.

## Security review

- Session cookie remains HttpOnly, SameSite and capped at 14 days.
- Signup API validates role, password strength and duplicate accounts server-side.
- Creator and agency profile writes no longer trust the client.
- Error copy never reflects raw provider or Firestore text.
- The source-map guard was not weakened.
- No secret was added to the repository.

## Remaining risks

1. The Vercel preview allowlist still excludes this branch.
2. Driver signup needs a Supabase-enabled environment for an end-to-end pass.
3. Customer signup needs a test WhatsApp number and provider sandbox.
4. The peer-status gate is still limited to agent and driver by product decision.
5. Sending users to `/<role>/dashboard` before status approval remains the
   existing behavior for the other portals.

## Recommended rollout

Follow `docs/AUTH-ROLLOUT.md`. Do not merge, push or deploy Firestore rules
without owner approval.
