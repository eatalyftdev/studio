# EataLyft CHANGELOG (human-verified edits only)

## 2026-10-03 — JARVIS Python service: install/run reliability + webhook auth

### Security: the WhatsApp webhook accepted anonymous requests (fixed)

`POST /webhook` performed **no authentication at all**. Verified against the
running service: an anonymous POST returned `HTTP 200 {"status":"ok"}` and
queued the full pipeline — mark-read against Meta, an LLM invocation, and a
WhatsApp reply to a caller-chosen phone number. Anyone who learned the public
webhook URL could send messages as the business.

`GET /webhook` also fell back to a hardcoded token `eatalyft-jarvis-verify`, so
the Meta handshake succeeded on any deployment whose operator had not set one
(verified: `HTTP 200`, challenge echoed).

- `POST /webhook` now verifies Meta's `X-Hub-Signature-256` HMAC-SHA256 over
  the **raw body** against `META_APP_SECRET`, constant-time, **before** the body
  is parsed or any background work is scheduled.
- `WEBHOOK_VERIFY_TOKEN` has no default and is a required variable.
- Tests sign payloads the way Meta does, and assert 401 for unsigned,
  bad-signature and tampered-body requests.

After: anonymous POST `401`, default token `403`, correct token `200`.

### Config: fail fast instead of a bare `KeyError`

Missing config used to surface as `KeyError: 'WHATSAPP_TOKEN'` from inside the
lifespan handler, with no hint what to set. New `bridge/config.py` resolves
`.env` relative to the service root (so the service boots identically from the
repo root, from `eatalyft-jarvis/`, or a container), lists every unset required
variable with its purpose, and exits 1.

### Dependencies and hygiene

- `numpy` declared explicitly — imported by `jarvis/memory.py` but previously
  only present transitively.
- `.env.example` reduced to names only, so nothing can be pasted into
  production by accident; added the variables it was missing (`META_APP_SECRET`,
  `ANTHROPIC_MODEL`, `EMBEDDING_MODEL`, `MEMORY_DIR`, `MEMORY_TOP_K`).
- `eatalyft-jarvis/.venv/` gitignored.

### Hosting decision (documented, not deployed)

**Separate always-on host (Railway), not Vercel serverless.** `torch` is a
528.9 MB wheel against Vercel's 500 MB Python function limit, and
`jarvis/memory.py` writes a FAISS index to local disk that serverless discards
on every cold start. Existing `deploy/Dockerfile`, `deploy/railway.toml`,
`deploy/docker-compose.yml` and `deploy/nginx.conf` are ready to use. Rationale
and measured limits: `docs/JARVIS-HOSTING.md`.

Python suite: **17 → 23 passing**.

## 2026-10-02 — Firestore database identity + ledger cutover audit

### Firestore targets the named database `eatalyft` (fixed)

The project has **no `(default)` database**. `firebase firestore:databases:list`
returns exactly one entry: `projects/eatalyft237/databases/eatalyft`
(ENTERPRISE, europe-west4, created 2025-12-07). Every SDK call that omitted the
database ID was therefore targeting a database that does not exist and failing
`NOT_FOUND` — which surfaces as *empty data*, not as a configuration error.

New: `src/lib/firebase/database-id.ts` (default `eatalyft`, server env
override). All init sites now pass it explicitly: `src/lib/firebase-admin.ts`,
`src/ai/firebase.ts`, `src/firebase/index.ts`, `src/lib/firebase/client.ts`,
`src/lib/analytics.ts`, `src/lib/error-logger.ts`, `mobile/shared/firebase.ts`,
`apps/eatalyft-realtor/lib/firebase.ts`. `firebase.json` switched to the named
target array form. `src/api/bus/book-trip/route.ts` stopped building its own
app instance and now shares the singleton. Guarded by
`tests/firestore-database-id.test.ts` (+6, suite now **154 passing**;
`npx tsc --noEmit` clean).

### Live Firestore security rules do not exist

`GET /v1/projects/eatalyft237/rulesets` → `{}`, `/releases` → `{}`,
`/databases/eatalyft/rules` → 404. **No ruleset has ever been deployed** — so
the rules are neither open nor expired, they are absent. Client SDK access
denies; Admin SDK bypasses rules entirely, which is why the app still works.
The 925-line `firestore.rules` in-repo is therefore **unverified and unproven
in production**. Emulator verification is blocked: no JRE on this machine.
**Do not deploy rules until the emulator passes.** See ARCHITECTURE.md §30.

### `service_role` cannot read most Postgres tables (blocks ledger work)

With a valid service-role key: `wallets` → 200 (14 rows), but `profiles`,
`rides`, `food_orders`, `parcels`, `listings`, `kyc_profiles`,
`app_settings`, `role_permissions` and every `*_profiles` table → **403
`permission denied`** (PostgreSQL 42501). Most likely `002_rls.sql` never
landed. No true full backup was possible, so **no migration was applied**.
See ARCHITECTURE.md §31.

### Firestore → Supabase ledger cutover: audited, planned, NOT started

Completed a full inventory of Firestore money writers: **34 files** mutate
balances, and **none** call `wallet_transfer()`. Also found that
`src/api/` is outside `src/app/` and is therefore unrouted dead code —
`src/api/admin/collect-cash/route.ts` duplicates the live
`src/app/api/admin/collect-cash/route.ts`, alongside dead
`src/api/mesomb/callback/route.ts` and `src/api/whatsapp/twilio.ts`.

Design written up in **`docs/LEDGER-CUTOVER-PLAN.md`**: read-only probe phase →
freeze → opening-balance backfill → writer-by-writer switch (admin first,
P2P transfer last) → Firestore becomes a read-only mirror → reconcile to zero →
delete the dual path. Explicitly **no dual-writer window**. Unresolved
design gaps recorded in the plan: multi-currency sub-wallets have no ledger
home, 3–4-way promo splits need all legs, and
`src/ai/flows/payment-flow.ts` is a model-orchestrated writer that must be made
deterministic before it can be reconciled.

### Docs corrected to match reality

`ARCHITECTURE.md` gained a **READ FIRST** banner and per-section status
labels (§21–§28) so unapplied Postgres work is no longer presented as live;
added §30 (database identity + rules), §31 (grant defect), §32 (exact applied
vs pending migration list). Test counts corrected to 154.

### Incident: ARCHITECTURE.md UTF-8 corruption (repaired, no data lost)

A bulk edit used PowerShell `Get-Content -Raw` / `Set-Content -Encoding utf8`,
which round-tripped the file through the ANSI code page and double-encoded
every non-ASCII character (em dashes, `§`, box-drawing rules in the auth
diagram) while adding a BOM. Detected immediately, fully reversed by a cp1252
round-trip, verified zero residual mojibake and no U+FFFD, and re-saved as
UTF-8 without BOM. **Only one character was unrecoverable** (a `§`) and was
restored by hand. Use the editor tooling for UTF-8 docs — never PowerShell
`Get-Content`/`Set-Content`.

## 2026-10-02 — Phase 1 audit: 4 defects found and fixed

Audit-first pass over the claimed Phase 1–10 build. Every finding below was
reproduced in code before being fixed; nothing here is aspirational.

### Defects found and FIXED
- **JARVIS still pointed at dead Railway services.** `skills/rides.py`,
  `skills/food.py`, `skills/parcels.py`, `skills/wallet.py` and
  `.env.example` used `RIDE_API_URL`/`FOOD_API_URL`/`PARCEL_API_URL` and
  `/api/rides/book`, `/api/orders`, `/api/parcels/book`,
  `/api/rides/nearby-drivers`, `/api/wallet/{uid}/...`. All now use the single
  `EATALYFT_API_URL` monolith base and the real `/api/v1/*` routes. Retired env
  vars deleted; rides/parcel booking now require coordinates + pre-quoted fare
  so a bogus fare can never be invented by the skill.
- **Stale status-page labels.** `src/app/status/page.tsx` still advertised
  retired `payment_api` / `dispatch_api` services (and an "EataPay" label) that
  no longer exist in the health report.
- **Payment health checks were fake.** `checkNotchpay()` / `checkMeSomb()`
  reported `up` with `latencyMs: 0` purely because env keys were present —
  a fully down gateway showed green. They now issue real HTTP probes with a 4s
  timeout: any response (incl. 401) proves reachability, 5xx/network/timeout is
  `down`, and missing keys short-circuit without touching the network.
- **Misleading ledger docs.** See "Not yet true" below.

### Tests added (+9, suite now 148 passing)
- `tests/health-checker.test.ts` (4) — proves the gateway check is network-based,
  that 401 ⇒ reachable, 5xx/ECONNREFUSED ⇒ down, and that missing keys never probe.
- `tests/payment-webhooks.test.ts` (4) — Notch signature valid/tampered/missing,
  event status mapping, MeSomb HMAC + timestamp replay window.
- `tests/bus-tickets.test.ts` (+1) — cross-agency scope denial for
  `canAccessAgency`, admin passthrough.

## 2026-10-02 — Monolith consolidation (Phases 1–10)

### Removed (see ARCHITECTURE.md §20)
- `mesomb-microservice/` Express app deleted; all payment execution is
  in-process (`src/lib/mesomb-service.ts`, `src/lib/notchpay-service.ts`).
- Railway proxy-first path removed from 9 routes (rides ×3, food ×3, parcel
  ×3); `src/lib/api-config.ts` is a retired stub.
- Env vars retired: `MESOMB_MICROSERVICE_URL`, `MESOMB_SERVICE_KEY`,
  `EATAPAY_INTERNAL_KEY`, `USE_EXTERNAL_PAYMENT_SERVICE`, `RIDE_API_URL`,
  `FOOD_API_URL`, `PARCEL_API_URL`. Only JARVIS/Elyft AI stays external.

### Added
- **Payments (Phase 2):** `GatewayProvider` spec surface (NotchPay + MeSomb),
  DB-driven routing (`payment_providers`), circuit breaker (3/2min → open
  5min → half-open) with 9 passing fallback tests, verify-before-fallback
  (no double charge), `payment_attempts` audit, `gateway_webhook_events`
  dedup mirror, `/api/admin/payments/providers` + `/attempts`,
  `/admin/payments/providers` console. Migration `20261003`.
- **People/orgs (Phase 3):** canonical profile columns, `agency_managers`,
  `sub_agents`, `station_staff`, `hotel_owners`, `realtors`, `organizations`
  + `memberships`, `data_merge_conflicts`, read views, agency-scoped RLS.
  Migration `20261004`.
- **Bus (Phase 4):** `buses`, `bus_routes`, ticket verify columns,
  immutable `activity_logs`, reconciliation view, member RLS; hardened
  validate-ticket (zod/rate-limit/trip-match/log mirror); new sub-agent,
  reconciliation and sales-report endpoints + panels; cross-agency hole in
  station-report closed. Migration `20261005`.
- **Hotels/listings (Phase 5):** org/owner joins + backfill, owner/admin RLS,
  KYC re-check at publish (listings + hotels), admin edit-anywhere.
  Migration `20261006`.
- **Parcels (Phase 6):** status machine (tested) + DB guard trigger,
  `parcel_events`, `parcel_assignments`, hashed delivery OTP (tested),
  photo proof, 85/15 earnings on delivery, manual + auto-suggest assignment,
  accept/decline, 5-min cron reassignment; dispatch endpoints authenticated.
  Migration `20261007`.
- **Wallets/ledger (Phase 7):** double-entry `ledger_accounts`/`ledger_entries`
  (append-only + balanced-commit triggers), `wallet_transfer()` SECURITY
  DEFINER (locks, KYC, limits, idempotency, auto-provision), transaction PIN
  + 3-strikes/5h IP block on transfers, withdrawals end-to-end (Notch
  transfers, auto-approve threshold, verify-or-reverse), ledger history +
  admin search + CSV, nightly reconcile job. Migration `20261008`.
- **Chat (Phase 8):** `conversations`, `conversation_members`, `messages`,
  `message_receipts`, `conversation_reports` + member RLS + Realtime,
  send/read/report-block endpoints with push fan-out. Migration `20261009`.
- **Status (Phase 9):** 22 live services (gateway w/ fallback-degraded,
  ledger, withdrawals, chat, push, hotels/listings, WhatsApp, KYC, auth,
  database…), retired-proxy probes removed, degraded-reason display.

### Fixed
- `tests/mobile-contracts.test.ts` currency regex (narrow-NBSP aware).
- Test suite: **139/139 pass.** Typecheck: clean.

### Not yet true (do not plan around these)
These were asserted by the Phase 1–10 report but are **false today**. They are
recorded here so nothing downstream treats them as done:
- **No migration has been applied.** `20261003`–`20261009` exist only as files.
  Every Postgres table, RLS policy, trigger and `wallet_transfer()` in those
  files is scaffolding until they are applied and verified.
- **The Postgres ledger is not the money path.** `POST /api/wallet/transfer`
  settles entirely in Firestore and never calls `wallet_transfer()` or writes
  `ledger_entries`; the same is true of withdrawal holds. Firestore is the real
  system of record, so `flag_ledger_mismatches()` is not yet a meaningful
  reconciliation. Wiring the RPC is deliberately NOT done here — it would break
  a working money path against an unmigrated database.
- **`next build` does not complete** (socket hang / heap OOM), so no production
  bundle has been verified.
- **`npm run lint` is not a real gate** — it prompts for ESLint config and
  there is no committed ESLint config.
- **Firebase deploy failed** (HTTP 403, billing not enabled); no rules or
  indexes are deployed.
- **No live E2E**: no sandbox payment run, no device push delivery, no
  cross-agency RLS test against a live DB.

### Deploy / manual steps (owner)
1. Supabase SQL editor — apply FORWARD migrations in order (the CLI cannot
   push this layout; see final report):
   `20261002` (if not applied) → `20261003` → … → `20261009`.
   Verify: `select * from payment_providers;` (2 rows),
   `select flag_ledger_mismatches();` (must return 0).
2. Firebase: enable billing on project `eatalyft237`, then
   `firebase deploy --only firestore --project eatalyft237`
   (5 new composite indexes + rules).
3. Vercel env: `CRON_SECRET` (≥16 chars); nightly
   `/api/cron/ledger-reconcile` + 5-min `/api/cron/parcel-reassign`
   already registered in `vercel.json`.
4. Notch Pay: sandbox keys first (`NOTCHPAY_API_BASE` override supported);
   payouts need the private key (`X-Grant`) + a static egress IP.
5. E2E matrices (device push, KYC webhook, withdrawal poll) — owner-run,
   steps in the final report.
