# FIXES — Release Auth Hardening (register/login)

All four fixes are minimal, behaviour-preserving except where the old behaviour
was the bug. Regression tests: `tests/auth-fixes.test.ts` (`npm run test:unit`).
Race/lockout paths need a live backend — manual probes below.

---

## Fix 1 — Weak passwords accepted → shared strength policy

**Files:** `src/lib/auth/password.ts` (new), `src/app/api/v2/auth/signup/route.ts`,
`src/lib/otp/flow.ts` (`ProfileSchema.secret`)

**Was:** `password: z.string().min(8)` — `password123`, `aaaaaaaa` registered fine.
OTP profile `secret` was even weaker (`min(6)`, no classes).

**Now:** `passwordSchema` — ≥8 chars, ≥3 of 4 classes (lower/upper/digit/symbol),
plus a common-password blocklist. Shared by v2 signup and OTP profile secret,
so both paths enforce the same rule. Error shape unchanged (`VALIDATION_ERROR`
+ `issues[]`); clients surface the `reason` string.

**Verify:** `npm run test:unit` (auth-fixes cases) + manual:
`POST /api/v2/auth/signup` with `{"password":"password123"}` → `400 VALIDATION_ERROR`.

---

## Fix 2 — Duplicate registrations under race → atomic email claim

**Files:** `src/lib/auth/user-index.ts` (`claimEmail`, `emailClaimDocId`,
`EMAIL_CLAIM_COLLECTION`, `isAlreadyExistsError`), `src/app/api/v2/auth/signup/route.ts`

**Was:** `emailExists()` read-then-write. Two concurrent signups with the same
email both passed the check → two user docs + two index docs, one email.
(Index docs are keyed by random `uid`, so nothing else caught the collision.)

**Now:** signup runs a Firestore transaction that (1) creates a deterministic
claim doc `user_index_claims/{encodeURIComponent(email)}` via `tx.create`
(fails atomically when present), (2) writes the user doc, (3) writes the
`user_index` entry. The loser gets 409 `EMAIL_TAKEN` — same code as the
pre-check, so clients need no change. The old `emailExists` pre-check stays as
a fast path for the common case.

**Notes:**
- Admin SDK bypasses Firestore rules, so no `firestore.rules` change is needed;
  direct client writes to `user_index_claims` remain denied by default.
- Post-claim failures (wallet/token steps) intentionally keep the claim: the
  user doc exists, so login works; re-signup correctly returns 409.
- Wallet creation stays outside the transaction (idempotent by design —
  `createWallet` no-ops when the wallet exists).

**Verify (needs backend):** fire two identical `POST /api/v2/auth/signup` in
parallel → exactly one `201`, one `409 EMAIL_TAKEN`; `user_index` holds one doc
for the email.

---

## Fix 3 — OTP verify lockout → typos no longer burn the IP block

**Files:** `src/lib/otp/flow.ts` (`verifyCode`), `src/lib/otp/abuse.ts` (unchanged API)

**Was:** every `WRONG_CODE` (ordinary typo) called `recordIpFailure(ip)`, and
`recordIpSuccess` was defined but **never called**. Three mistyped codes within
an hour → 5h IP block, and the request-code path honours IP blocks too — total
lockout with no recovery except waiting. Behind carrier-grade NAT one user's
typos locked out everyone sharing the IP.

**Now:** only an exhausted code (`CODE_DEAD`, i.e. `maxAttempts` consecutive
misses) counts toward the IP counter; single typos cost just one of the code's
attempts. Successful verification calls `recordIpSuccess(ip)`, resetting the
counter as originally designed. Per-code attempt caps + resend cooldowns + the
per-phone send-flood ladder are untouched, so guessing attacks are still
contained.

**Verify (needs backend):** 3 wrong codes → `401 WRONG_CODE` each, no `BLOCKED`;
5th wrong (default knobs) → `410 CODE_DEAD`; immediate new-code request → `200`
(no IP block); correct code → success.

---

## Fix 4 — Portal logins dropped `?redirect=` → honour it in useLogin

**Files:** `src/hooks/useLogin.ts` (`redirectTo` option), 
`src/components/auth/SubdomainLogin.tsx` (reads `?redirect=`),
`src/lib/auth/password.ts` (`safeRedirectTarget`)

**Was:** middleware appends `?redirect=<path>` when bouncing unauthenticated
users to login (documented in `ARCHITECTURE.md`), and `LoginForm` honoured it —
but every portal login page renders `SubdomainLogin`, which delegates
navigation to `useLogin`, which always `router.replace(getDashboardForRole(role))`.
Deep-links died on every portal login.

**Now:** `SubdomainLogin` reads `?redirect=` and passes it to `useLogin`, which
prefers it over the dashboard. Targets are validated same-origin
(`safeRedirectTarget`: leading `/`, no `//`, no backslashes, ≤500 chars) —
same guard shape as `LoginForm`, so no open redirect. Invalid/absent target →
role dashboard as before. `mustChangePassword` gate still takes precedence.

**Verify:** logged-out `GET /driver/earnings` → `/driver/login?redirect=/driver/earnings`
→ login → lands on `/driver/earnings`. `?redirect=//evil.com` → dashboard (blocked).

---

## What was deliberately NOT changed

- Login `password: z.string().min(1)` stays — login must not leak policy hints.
- Phone uniqueness on v2 signup stays unchecked (numbers may be shared/reassigned;
  OTP layer owns number reservation via `reserved_phones`).
- `LoginForm` / `RoleSignupForm` / `UserOtpSignupForm` redirect handling untouched.
- No RBAC, ledger, FX, or KYC logic touched.
