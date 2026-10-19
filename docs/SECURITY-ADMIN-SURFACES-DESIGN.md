# Security design — admin surfaces & the `ADMIN_SECRET` bypass (bottleneck #10)

Status: **design only, awaiting approval.** No code has been changed. Money-path
changes still require a separate design note and explicit approval.

Scope: the unauthenticated admin routes and the shared-secret bypass that
currently grants full admin, identified as bottleneck #10 in
`docs/CAPACITY-MODEL.md`.

---

## 1. What the problem actually is

Two distinct issues, often conflated:

**Issue A — a shared secret is a universal admin key.** `ADMIN_SECRET`,
presented as a Bearer token, authenticates *any* `withAuth`/`withAdminAuth`
route and can impersonate any user.

- `src/lib/api-auth.ts:124-134` (`tryAdminBypass`) — `Authorization: Bearer
  <ADMIN_SECRET>` returns a decoded token with `role: 'admin'`, uid `CRON_SYSTEM`,
  or an arbitrary uid from `X-On-Behalf-Of-Uid`.
- `src/lib/api-auth.ts:581` (inside `withAuth`) — the same bypass, and
  `X-On-Behalf-Of-Uid` sets `decoded.uid` to **anyone**, with
  `X-On-Behalf-Of-Role`.
- `src/lib/api-auth.ts:381-384` — the bypass is explicitly trusted to grant
  admin from a role claim with no `admins/{uid}` doc (revocation-safety carve-out).

Consequences of one leaked secret: full admin, any-user impersonation, across
every route that uses these wrappers. There is no per-route scope, no expiry, no
audience, no replay protection.

**Issue B — some admin routes have no auth at all.** Verified by reading the
handlers (not just a keyword scan):

| Route | Method(s) | Auth today | Verified by |
| --- | --- | --- | --- |
| `/api/admin/db-setup` | POST | **weak** — compares `x-admin-key` to the last 24 chars of `SUPABASE_SERVICE_ROLE_KEY`, and **bypasses auth entirely when `host` looks internal** (`localhost`/`0.0.0.0`/`replit`) | read |
| `/api/admin/migration-status` | GET | **none** — DB table counts | read |
| `/api/admin/email-templates` | GET/POST/PUT/DELETE | **none** — reads/writes templates via service-role | read |
| `/api/admin/users/search` | GET | **none** (docstring *claims* "admin-only … session cookie", code does not check it) | read |
| `/api/admin/bootstrap` | POST | `ADMIN_BOOTSTRAP_SECRET` header (also accepted in body) | read |
| `/api/admin/send-password-resets` | POST | imports `verifySession` — needs confirmation the check is enforced before use | partial |
| `/api/admin/waha/{check,qr,restart,status}` | various | **410 retired** — all return `WAHA_RETIRED`; no gateway control remains | read |
| `/api/admin/whatsapp/broadcast` | POST | **Firebase ID token required, but no admin check** — any authenticated user can mass-send; `maxDuration 300` | read |
| `/api/admin/hotels`, `/api/admin/integrations/credentials/[id]`, `/api/admin/integrations/unlock` | various | **none** | scan |

The worst of these are `/api/admin/users/search` (any caller can enumerate
user PII), `/api/admin/email-templates` (any caller can read/write templates), and
`/api/admin/whatsapp/broadcast` (any *authenticated* user can mass-send). `waha/*`
is already retired (410), so it is a non-issue.

**Scan caveat.** A static scan of all 339 `src/app/api/**/route.ts` found **104
routes with none of the known auth keywords**. Most are legitimately public
(health, locations, FX rates, signup/OTP, hotel search). The list must be
individually confirmed before acting — absence of a keyword is not proof of
absence of auth (a route may use a helper not in the scan). The routes in the
table above are confirmed by reading; the rest are **flagged, unconfirmed**.

---

## 2. Coupling that makes this non-trivial

`ADMIN_SECRET` is not only an auth factor. It is also:

- the **OTP pepper** — `src/lib/otp.ts:15`, `src/lib/otp/crypto.ts:10`
  (`?? 'eatalyft-otp-pepper'`, a hardcoded fallback);
- the **FX quote secret fallback** — `src/lib/fx/quotes.ts:44`
  (`FX_QUOTE_SECRET ?? ADMIN_SECRET`);
- an accepted cron credential — `/api/cron/*`, `/api/fx/refresh`;
- the **internal-fetch forwarding secret** — `src/lib/internal-fetch.ts:50`.

So rotating it is coupled to OTP validity and FX quotes, and a leak compromises
OTP hashes. Any fix must **decouple** these before rotating anything.

---

## 3. Proposed design (no code yet)

### 3.1 Split the one secret into purpose-scoped secrets

| New variable | Purpose | Replaces |
| --- | --- | --- |
| `OTP_PEPPER` | OTP HMAC pepper only | `ADMIN_SECRET` as pepper |
| `INTERNAL_TOKEN_SECRET` | signs short-lived internal tokens | `ADMIN_SECRET` as auth |
| `CRON_SECRET` | cron/Vercel invocations | `ADMIN_SECRET` as cron |
| `ADMIN_BOOTSTRAP_SECRET` | one-time super-admin provisioning | unchanged |

Keep `FX_QUOTE_SECRET` as-is (stop falling back to `ADMIN_SECRET`).

### 3.2 Replace the static-secret bypass with signed internal tokens

Instead of `Authorization: Bearer <ADMIN_SECRET>`:

- Internal callers mint a token: `base64(payload).hmacSHA256` where payload is
  `{ aud, sub, act?, exp (≤60 s), iat, jti }`, signed with
  `INTERNAL_TOKEN_SECRET`.
- `aud` is an audience: `cron`, `jarvis:v1`, or a specific internal job. A
  `jarvis:v1` token may impersonate via `act`; a `cron` token may not.
- Verification: signature + `exp` + `aud` allowlist + `jti` replay cache (Redis,
  fail-closed for money routes, fail-open elsewhere).
- **Impersonation (`X-On-Behalf-Of-Uid`) is only honoured for `aud=jarvis:v1`**,
  and **never on `/api/admin/*`**.

Trade-off: more moving parts and a shared clock; mitigated by short TTL and
keeping the mint helper in one place. Net win: a leaked token expires in 60 s
and is audience-scoped, unlike a permanent master secret.

### 3.3 Guard every admin route

- Wrap all confirmed-unguarded admin routes in `withAdminAuth(handler, <perm>)`
  with the **least** permission (`withdrawn`, `transactions`, `content`, …).
- Routes that are one-off operational tools (`db-setup`, `migration-status`,
  `email-templates` seeding) become **production-disabled** (404/410 when
  `NODE_ENV=production`) and run only via a script or a protected admin action.
- `bootstrap` keeps `ADMIN_BOOTSTRAP_SECRET`, but: secret only in the header
  (never the body), constant-time compare, rate-limited, and **auto-disabled
  once a super-admin exists**.

### 3.4 Fail-closed guardrails

- **Boot gate**: refuse to start in production if any auth path still accepts
  `ADMIN_SECRET`, or if `OTP_PEPPER`/`INTERNAL_TOKEN_SECRET` are unset. Hook into
  the existing `tests/boot-env-gate.test.ts` + `src/lib/env.ts` registry
  (`ADMIN_SECRET` currently `boot: true`).
- **CI test**: assert every `src/app/api/admin/**/route.ts` imports one of the
  auth wrappers (or is explicitly allowlisted with a reason + expiry). This
  turns Issue B into a build failure.
- **Audit + rate limit** all admin mutations; log `adminUid`/`grantedBy`
  (`resolveAdminContext` already returns `grantedBy`).

### 3.5 Rollout

1. Land the CI test **allowlisting current state** (no behaviour change) — makes
   drift visible immediately.
2. Introduce `OTP_PEPPER` and `INTERNAL_TOKEN_SECRET`; switch OTP and internal
   callers; keep `ADMIN_SECRET` accepted for one release with a warning.
3. Remove the `ADMIN_SECRET` auth branch; drop it from `env.ts` `boot`.
4. Add auth to the unguarded admin routes; disable the operational ones in prod.
5. Rotate `ADMIN_SECRET` (now unused for auth) and any secret that ever shared it.

Every step is staging-first, with the emulator/unit tests green, production on
your approval.

---

## 4. What this touches / risks

- **Jarvis `/api/v1/*` forwarders** (`internal-fetch.ts`, `/api/v1/rides/request`)
  currently rely on the bypass — they must mint internal tokens first, or they
  break. Highest-risk migration point.
- **Cron** (`/api/cron/*`, `/api/fx/refresh`) already accept `CRON_SECRET`;
  keep `CRON_SECRET` first-class and drop the `ADMIN_SECRET` fallback last.
- **OTP**: switching the pepper **invalidates outstanding OTPs**. Do it in a
  low-traffic window and accept one round of re-requests.
- **Money path**: `resolveAdminContext`/`withAdminAuth` gate refunds, withdrawals
  and fintech wallets — this is money-path-adjacent, so it needs this design note
  + your approval before merge (per your instruction).

---

## 5. Decisions (answered 2026-10-19)

1. **Split-secret + signed-internal-token direction — APPROVED** (§3.1–3.2).
2. **Both** — wrap confirmed-unguarded routes in least-privilege auth **and**
   production-disable the operational tools (`db-setup`, `migration-status`,
   `waha/*`).
3. **Rotate `ADMIN_SECRET` only after the split**, because it is also the OTP
   pepper; plan the OTP impact explicitly (outstanding OTPs are invalidated).
4. **Parallel branch**, interim guard **first**, then the full redesign.

---

## 6. Interim guards shipped (branch `security/interim-admin-guards`)

A minimal, reviewable first step — **no money-path files**. Verified: `tsc
--noEmit` 0 errors; `tests/admin-route-guards.test.ts` 4/4 pass.

| Route | Change |
| --- | --- |
| `email-templates` (GET/POST/PUT/DELETE) | wrapped in `withAdminAuth` |
| `users/search` (GET) | wrapped in `withAdminAuth` |
| `migration-status` (GET) | wrapped in `withAdminAuth` **and** returns 404 when `NODE_ENV=production` |
| `whatsapp/broadcast` (POST) | now admin-gated via `withAdminAuth` (previously only verified *any* Firebase token); hand-rolled `verifyIdToken` removed |
| `db-setup` (POST) | returns 404 when `NODE_ENV=production` (kept dev-only weak key + localhost check) |
| `waha/*` | already `410 WAHA_RETIRED` — no change |

Break-glass note: `withAdminAuth` still honours the `ADMIN_SECRET` Bearer bypass
(§1 Issue A) — that removal is the full redesign, step 3. This interim change only
closes the "no auth at all" holes.

**Abuse-log search:** local logs (`tmp/*.log`, `*.err.log`, `firestore-debug.log`)
contain only build-time route listings for these paths — no request hits, no
200/403 evidence. Production evidence is **not accessible from here**: Vercel
runtime logs (CLI logged out; Hobby retains 1 hour) and Meta/WhatsApp message
usage (no API access). Pull these yourself and grep `/api/admin/users/search`,
`/api/admin/whatsapp/broadcast`, `/api/admin/email-templates`, `/api/admin/db-setup`
for non-admin source IPs before/after the deploy date.

---

## 7. Pre-merge verification (required before merging this branch)

> **Temporary build allowance — remove before merge.** `vercel.json` is strict JSON
> (comments are not supported), so the preview allowlist lives in `ignoreCommand`:
> `security/interim-admin-guards` was added to the existing `main` /
> `feat/bus-trip-manifests` exclusions. Delete that clause in the merge commit so
> only `main` deploys afterwards.

Deploy the branch to a **preview** (no push/merge yet) and verify with real admin
accounts:

1. **Email templates** — list, create, update, delete from the admin UI. The caller
   must send the credential `withAdminAuth` expects (Firebase ID token via
   `Authorization: Bearer`, or the session cookie) — confirm no 401 loop and **no
   self-lockout**.
2. **User search** — search by name and email in the UI; confirm results, and that
   a non-admin account receives **403**.
3. **WhatsApp broadcast** — send to a *single* CSV number or a tiny audience.
   Confirm the admin token path works and a non-admin token is rejected. Do **not**
   run a full broadcast.
4. **Production-only tools** — in the preview (`NODE_ENV=production`), confirm
   `POST /api/admin/db-setup` and `GET /api/admin/migration-status` return **404**.
5. Confirm `ADMIN_SECRET`-Bearer still works for cron/internal callers (unchanged
   until the full redesign).

Rollback: revert the commit; no data migration is involved.

---

## 8. Abuse-log checklist (owner: user)

Pull and archive each, then grep the four paths:

- [ ] **Vercel → Project → Logs** (or an external log drain):
      `/api/admin/users/search`, `/api/admin/whatsapp/broadcast`,
      `/api/admin/email-templates`, `/api/admin/db-setup`,
      `/api/admin/migration-status`. Note source IP/UA, status, and count. Hobby
      retains only 1 hour — export during the review window or add a log drain.
- [ ] **Meta WhatsApp Manager → Insights / message history**: outbound volume per
      day and any spike not explained by a known campaign.
- [ ] **Supabase → `email_templates`**: `updated_at` / insert history — any edit or
      new template you did not author.
- [ ] **Firebase Auth → users**: unexpected accounts, last-sign-in anomalies,
      `customClaims.role` set without an approved change.
- [ ] **Firestore `wa_campaigns`**: campaigns not created by an admin (audience,
      totals, timestamps).
- [ ] Record findings here (dates, counts, IPs). If abuse is confirmed, rotate the
      Supabase service-role key + Meta token and treat it as an incident.
