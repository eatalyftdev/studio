# EataLyft MariaDB Migration — Implementation Plan

**Target repository:** `eatalyftdev/studio`  
**Target branch:** `main`  
**Architecture:** Next.js 15 + Expo + MariaDB + Firebase  
**Status:** Phase 0 repository review in progress; branch reconciliation and staging deployment preparation  
**Production policy:** no automatic production deployment; production remains a manually approved release.

## Approved architecture decisions

| Domain | Authoritative system | Supporting system |
|---|---|---|
| Business records | MariaDB | Firestore read/realtime projections where justified |
| Identity | Firebase Authentication | MariaDB `profiles.firebase_uid` unique mapping |
| Financial ledger | MariaDB | Firebase read projections only |
| Wallet balance | Derived from the MariaDB ledger | Optional cached projection; never a second authority |
| Live GPS | Firebase Realtime Database | Periodic MariaDB snapshots and trip history |
| Notifications | MariaDB durable notification/delivery records | FCM delivery and Firebase realtime updates |
| Media | Firebase Storage files | MariaDB metadata and ownership |
| Reviews | MariaDB | Firebase read projection only if a concrete realtime use case requires it |
| Integration credentials | MariaDB encrypted configuration | Encryption key held outside the database and repository |
| Audit trail | MariaDB | Operational logs may additionally be shipped to monitoring |
| Payment provider | Maviance Smobilpay only | Legacy providers removed only after dependency and historical-event checks |
| Supabase/PostgreSQL | Migration source during transition | Retain an export/archive until cutover is verified |

Firebase Auth, RTDB, FCM, Storage, Functions and Firestore are not to be indiscriminately removed. Firestore business projections must be server-written and protected against unauthorized client writes.

## Repository findings from the staging branch review

The following facts were observed in tracked files and are migration blockers, not assumptions:

1. `package.json` still includes `@supabase/supabase-js`, `pg`, and `@hachther/mesomb`; there is no MariaDB driver in the inspected dependency manifest.
2. `.env.example` still documents Supabase/PostgreSQL variables and legacy MeSomb/Fapshi configuration. Its payment comments conflict with the approved Maviance-only target.
3. `ENV-REGISTRY.md` still describes Supabase as a required service and Firestore as authoritative for some business data. It must be reconciled with the approved ownership model.
4. `README.md` still documents MeSomb as the payment protocol and its webhook microservice.
5. `src/lib/payments/ledger.ts` writes payment intents and ledger entries to Firestore and sets the payment provider to `fapshi`. This conflicts with the approved MariaDB-authoritative ledger and Maviance-only provider direction. It must not be mechanically replaced without mapping every caller, webhook and historical transaction.
6. `src/lib/firebase/database-id.ts` currently hard-codes `(default)`; `.env.example` also uses `(default)`. The intended staging/production named Firestore database IDs have not yet been provisioned or verified. Do not create or deploy Firebase resources as part of this code-only plan.
7. The existing `.github/workflows/check.yml` runs on `main` pushes and pull requests targeting `main`; staging pushes are not currently a CI trigger in that workflow.
8. The inspected `next.config.js` skips Next's in-build type/lint passes. The existing CI separately runs TypeScript, unit tests, link checks and a production build; those external gates must remain blocking.

## Phase 0 — Repository and dependency audit

**Goal:** establish the exact migration surface before changing runtime data paths.

Tasks:
- Pin the exact staging HEAD and compare it with main.
- Inventory every Supabase client, SQL query, RPC, edge function, webhook, cron and environment variable.
- Inventory PostgreSQL tables, views, functions, triggers, extensions, indexes and migration history.
- Inventory Firestore collections and RTDB paths that overlap business data.
- Map all payment initiation, callback, webhook, refund, reversal, payout and reconciliation paths.
- Identify background workers, Redis/BullMQ jobs, Socket.IO processes and scheduled tasks.
- Record data volume, primary keys, foreign keys, nullability and data-quality exceptions from a read-only source export.
- Verify Firebase project/database IDs and security rules without provisioning resources.

Exit criteria:
- Signed source-to-target inventory with no unexplained Supabase dependency.
- Identified data owner for every domain.
- Payment-provider dependency report and historical-event retention plan.
- Read-only PostgreSQL export and checksum inventory available to the migration operator.

## Phase 1 — Relational schema and migration design

**Goal:** produce a reviewed MariaDB schema before applying it.

Required design:
- MariaDB 11.x compatibility; InnoDB; UTC timestamps; explicit utf8mb4 collation.
- Internal stable primary keys and unique `profiles.firebase_uid` mapping.
- Race-safe unique constraints for normalized email/phone where applicable.
- Financial ledger with immutable entries, idempotency keys, currency and minor-unit amounts.
- `wallet_balances` as a transactionally maintained/derivable projection, never the source of truth.
- Notification and notification-delivery attempt tables.
- Media metadata table with Storage object path, owner, MIME type, byte size, visibility and lifecycle status.
- Review, integration credential metadata, audit log and location snapshot tables.
- Transactional outbox table with aggregate/version, event ID, attempts, next-attempt time, status and dead-letter/replay support.
- Explicit indexes, foreign keys, retention policies and data classification.

Exit criteria:
- Reviewed ERD and data dictionary.
- Reviewed forward migration sequence and rollback/restore procedure.
- Schema tests against the same MariaDB major version used by staging.
- No schema is applied to production during this phase.

## Phase 2 — MariaDB application foundation

Implement only after Phase 1 schema review:
- Server-only MariaDB connection pool with bounded connections and TLS where the network requires it.
- Environment validation that fails closed when required database configuration is absent.
- Transaction helper and typed repository/query layer.
- Migration runner with a schema-version table, advisory lock and checksum verification.
- Health endpoint that checks application readiness and MariaDB connectivity without exposing credentials or topology.
- Separate staging and production database configuration.
- No public database port exposure; prefer loopback/private network and firewall allowlisting.

Exit criteria:
- Connection, transaction, timeout, pool exhaustion and unavailable-database tests pass.
- Migration runner is repeatable and refuses checksum drift.
- Health endpoint returns a non-sensitive degraded/unavailable response on failure.

## Phase 3 — Data migration

- Take a consistent, read-only source export and preserve the original PostgreSQL dump and migration history.
- Transform PostgreSQL-specific types, UUIDs, JSON, enums, timestamps, numeric precision, arrays, PostGIS/geospatial data and extensions explicitly.
- Load in dependency order with foreign-key validation.
- Preserve source IDs or maintain explicit source-to-target ID maps.
- Reconcile counts, orphan records, unique keys, financial ledger totals and per-wallet balances.
- Produce machine-readable rejected-row and exception reports; never silently discard records.

Exit criteria:
- Repeatable migration from a clean staging database.
- Independent reconciliation report approved by the data owner.
- Restore test from the preserved source export.

## Phase 4 — Application integration

- Move business reads/writes to MariaDB incrementally by domain.
- Keep Firebase Authentication and resolve the Firebase UID to the MariaDB profile on every authenticated server request.
- Replace Supabase query/RPC dependencies with tested repositories/services.
- Keep Firestore projections server-owned; block direct client writes to MariaDB-authoritative business fields.
- Update mobile/web API contracts without changing unrelated UI or product behavior.
- Remove old clients/dependencies only when repository-wide references and runtime paths are proven absent.

Exit criteria:
- No active business path relies on Supabase.
- Authorization parity and role/tenant boundaries are tested.
- Existing web and Expo applications pass their respective checks.

## Phase 5 — Firebase synchronization and realtime

- Write the MariaDB business transaction and its outbox event atomically in one transaction.
- Process outbox events asynchronously with idempotency, ordering/version checks, bounded retries, dead-letter visibility and replay.
- Keep high-frequency live coordinates in RTDB; persist periodic, trip-scoped snapshots to MariaDB.
- Store notification intent/delivery history in MariaDB; dispatch through FCM and publish realtime status.
- Store files in Firebase Storage and metadata in MariaDB.
- Define explicit authorization, retention and cleanup for RTDB, Firestore and Storage.

Exit criteria:
- Simulated Firebase outage does not roll back committed MariaDB business transactions.
- Retried events do not duplicate payments, notifications or projections.
- Location and notification retention/authorization tests pass.

## Phase 6 — Payment and business acceptance

- Confirm Maviance Smobilpay API contracts, signing, idempotency, callback authentication, status transitions and reconciliation.
- Trace all old MeSomb, Notch Pay, EataPay and Fapshi references, including mobile clients, admin configuration, secrets names, webhook routes and outstanding transactions.
- Disable new initiation through retired providers only after the Maviance path is proven.
- Preserve historical provider references and process legitimate late callbacks safely.
- Test collection, payout/settlement where supported, failure, timeout, duplicate callback, reversal, refund and reconciliation.
- Test core business workflows and financial invariants on staging.

Exit criteria:
- Maviance-only new payment initiation verified end-to-end in the approved test environment.
- Historical transaction data remains queryable.
- Finance reconciliation and business acceptance signed off.

## Phase 7 — Supabase retirement and release readiness

- Verify zero live code, jobs, webhooks or scheduled tasks depend on Supabase.
- Archive PostgreSQL exports, schema, migration history and reconciliation reports.
- Remove obsolete Supabase code, packages, env variables and deployment settings in a separately reviewed change.
- Complete backup/restore and rollback drills.
- Produce production runbook, DNS/traffic plan, monitoring plan and rollback criteria.
- Require explicit production approval before any production database migration, DNS change, service deletion or deployment.

Exit criteria:
- Signed migration and rollback report.
- Staging acceptance complete.
- Production release remains manual and separately approved.

## CI, Git and release operating model

- GitHub `main` is the only long-lived source-of-truth branch. Staging is an environment, not a Git branch.
- All approved work is merged into `main` through reviewed pull requests from short-lived task branches.
- Pushes to `main` and pull requests targeting `main` run blocking CI.
- The intended release pipeline builds once from the exact `main` commit, deploys the immutable artifact to VPS staging, and records its commit SHA and checksum.
- After staging acceptance, the owner manually approves promotion of the exact same artifact to production. Production must never rebuild from a later source revision or deploy automatically on push/merge.
- SPanel must not independently poll GitHub, pull and rebuild. GitHub Actions owns build/package/deploy orchestration once the deployment contract is verified.
- Do not configure staging deployment until host, SSH access, exact path, runtime, process manager, health URL, secrets and rollback are verified.
- Keep Vercel as rollback until VPS staging is accepted; retain Sentry. Remove Vercel integration and stale variables only in a later verified retirement step.
- Configure GitHub rulesets/branch protection to require CI and prevent force pushes/deletion. Verify settings in GitHub; YAML alone does not enforce them.

## Explicit blockers — do not bypass

The following are required before executing the corresponding phases:

1. A verified, read-only PostgreSQL export and access to its schema/catalog. No production database credentials should be pasted into chat or committed.
2. MariaDB staging database endpoint, database name and restricted user provisioned by the server owner. Keep credentials in GitHub Environment secrets or the server secret store.
3. Confirmation of actual MariaDB server version, bind address, TLS/network path and backup/restore procedure.
4. Development and staging are requested to share one Firebase project/database with environment-specific data namespaces. Production Firebase isolation is a separate unresolved decision; verify RTDB, Storage, FCM and Auth sharing implications before production changes.
5. Maviance sandbox/test credentials configured privately and verified; no real credentials in Git.
6. Verified VPS deployment contract: host, SSH port/user, staging app path, runtime process name, health URL, build mode, upload/release strategy and rollback command.
7. Repository-wide dependency inventory. The GitHub code-search API was rate-limited during this review, so the initial findings above are not a complete symbol-level inventory.

**No production database, Firebase resource, DNS record, payment provider, or live service is changed by this document.**


## Branch reconciliation record (2026-12-08)

The branch comparison after the initial staging commits found:

- Common ancestor: `289ef3696b36bf8c36bd48150e31bc3229797a93`.
- `main`: 15 commits ahead of that common ancestor.
- `staging`: contains the migration-plan and CI-preparation commits made during this task.
- The branches have diverged; a direct fast-forward is not possible.

The latest main commit is `fdb2f72d1d5585e9be967ea5faf7ba3b4e94dff5` (`merge: purge legacy services into main`). Its committed `PURGE_PLAN.md` explicitly proposes removing **all** payments, wallets, ledgers, payment APIs and provider integrations. Its diff also removes payment initiation/webhook routes and provider modules, while adding a `PaymentPlaceholder` that disables payment-dependent operations.

That proposal conflicts with the owner's current, explicit decision: **retain payment functionality with Maviance Smobilpay as the only active provider**, and migrate the authoritative financial ledger to MariaDB. The purge plan is therefore historical/proposed material, not the approved target architecture. Do not merge main wholesale into staging or copy its payment removals into the migration implementation.

Reconciliation rules:
1. Preserve all approved `main` history and inspect all staging-only commits before integrating them.
2. Keep payment functionality and the Maviance-only target; do not apply the payment purge proposal.
3. Reconcile the archived `legacy/schema/` SQL history with the Supabase migration inventory; never execute reverse files as a migration shortcut.
4. Integrate only reviewed, approved staging-only documentation and CI changes into `main`.
5. Do not force-push, reset or delete either branch during reconciliation. After integration, treat `main` as canonical and staging as a deployment environment, not a development branch.

The full GitHub code-search endpoint returned HTTP 429 during this pass. Therefore the symbol-level inventory remains incomplete; the existing repository search must be resumed when the API rate limit clears.


## Runtime compatibility finding

The GitHub Actions run on the current main head reported `EBADENGINE` warnings for the installed Supabase JS packages and `googleapis-common`: their declared engine is Node.js >=22, while the workflow was using Node.js 20. The staging CI workflow has therefore been aligned to Node.js 22 for web and mobile checks. The inspected VPS runtime was previously Node.js 20.20.2; it must be upgraded and verified on the staging host before any Node 22-built application is deployed. This repository change does not upgrade the VPS.


## GitHub Actions preparation status

The reconciliation candidate contains CI configuration changes:
- `.github/workflows/check.yml` runs blocking web checks on pushes to `main`, pull requests targeting `main`, and manual `workflow_dispatch`.
- `.github/workflows/check.yml` uses Node.js 22.
- `.github/workflows/mobile.yml` uses Node.js 22 for mobile checks.

This automates validation only. It does not SSH to the VPS, deploy staging, or deploy production. The current repository inspection does not establish a verified deployment path, PM2 process name, app build mode, staging/production environment secrets, health-check URL or rollback command. A deploy workflow must not be fabricated until those are verified.

The first staging check run created during this task was cancelled when a newer commit superseded it. No completed green CI result is available for the latest staging HEAD. Run `check` manually from GitHub Actions using the new `workflow_dispatch` trigger, or push the latest staging commit from the owner's local Git client to start the normal push workflow.


## CI test maintenance — legacy payment adapters

The previous test suite included tests for Notch Pay, MeSomb, Fapshi fallback routing, and helper modules that are no longer present in the current application tree. Those tests failed at module resolution and described a multi-provider fallback design that is not the approved target architecture.

They have been retired rather than restoring deleted provider integrations. While payment execution remains deliberately fail-closed behind `PaymentPlaceholder`, CI now asserts that payment operations remain disabled. When the central EataLyft Payment Service is implemented, replace this guard with tests for:
- Maviance-only active provider routing;
- payment intent creation and immutable service-specific references;
- idempotent initiation and webhook processing;
- callback signature verification and replay protection;
- wallet, agency, vendor, handyman and Boxo ledger postings;
- reconciliation, refunds, reversals and retry/dead-letter behavior.

Do not interpret removal of the legacy tests as proof that the replacement Payment Service is complete. No live payment provider was enabled by this change.
