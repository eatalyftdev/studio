# Performance log

One row per load run. Numbers here replace the `[EST]` values in
`docs/CAPACITY-MODEL.md` §3 as they become available. Append only; never edit a
previous row (a re-run is a new row).

Status: **no runs recorded yet** — every entry below is a placeholder to be
filled by `load/` (see `load/README.md`).

## Legend

| Column | Meaning |
| --- | --- |
| Commit | `git rev-parse --short HEAD` at the time of the run. |
| Env | Deployment URL + plan (Vercel Hobby/Pro, Firestore edition, Upstash/ Supabase plan). |
| Scenario | k6 scenario name. |
| Load | Peak VUs + duration. |
| RPS | Achieved requests/second. |
| Latency | p50 / p95 / p99 in ms, measured. |
| Err | `http_req_failed` rate. |
| Ops | Firestore reads/writes and Upstash commands, if observable. |
| Verdict | pass / fail against the SLO in `CAPACITY-MODEL.md` §2. |

## Runs

| # | Date | Commit | Env | Scenario | Load | RPS | Latency p50/p95/p99 | Err | Ops | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| — | _pending_ | — | — | browse | 5,000 VUs | — | — | — | — | **not run** |
| — | _pending_ | — | — | authed-mix | 3,000 VUs | — | — | — | — | **not run** |
| — | _pending_ | — | — | payment-storm | 200 VUs | — | — | — | — | **not run** |
| — | _pending_ | — | — | webhook-replay | 1 VU, N fixtures | — | — | — | — | **not run** |
| — | _pending_ | — | — | wallet-contention | 50 VUs shared | — | — | — | — | **not run** |
| — | _pending_ | — | — | dependency-failure | 2,000 VUs | — | — | — | — | **not run** |

## Correctness gates (money path)

These are pass/fail checks, not latencies. Record the run that proves each one.

| Gate | Scenario | Result |
| --- | --- | --- |
| Zero double charges | payment-storm + webhook-replay | **not verified** |
| Zero lost credits | webhook-replay | **not verified** |
| Duplicate webhook = no duplicate credit | webhook-replay (`LOAD_WEBHOOK_REPEAT=3`) | **not verified** |
| Out-of-order webhook = correct terminal state | webhook-replay | **not verified** |
| Wallet cannot go negative under contention | wallet-contention (`LOAD_WALLET_SHARED=1`) | **not verified** |

## Build/CI baseline (already measured, not a load run)

| Date | Commit | Check | Result |
| --- | --- | --- | --- |
| — | — | `tsc --noEmit` | verified live: 0 errors |
| — | — | unit suite (`npm run test:unit`) | verified live: exit 0 (510/510 at last full count) |
| — | — | `next build` @ 4096 MB | verified live: compiled, no OOM |
| — | — | Firestore rules emulator | **unverified** (no Java locally; CI job exists) |
| — | — | clean-DB / RLS | **unverified** (no Docker locally; CI job exists) |
| — | — | Playwright E2E | **unverified** (needs preview/CI) |
| 2026-10-19 | `security/interim-admin-guards` | Java (emulator prerequisite) | **installed**: `Microsoft.OpenJDK.21` (openjdk 21.0.12.1 LTS) via winget; emulator now starts locally |
| 2026-10-19 | `security/interim-admin-guards` | Firestore rules emulator (`npm run test:rules`) | **0/11 pass** — emulator boots ("standard edition"), then every case fails with `Service firestore is not available`. Root cause: the repo depends on **both** newer modular `@firebase/*` (`app@0.14.13`, `firestore@4.17.0`, `auth@1.13.4`) **and** umbrella `firebase@11.10.0` (bundles `@firebase/app@0.13.2`), so the compat layer the rules tests use registers a different app singleton. Pre-existing, app-affecting → needs a dependency-alignment decision (do **not** change unilaterally). `@firebase/rules-unit-testing` pinned to `^4.0.1` (the `firebase@11`-compatible line) as part of this. |
| 2026-10-19 | `security/interim-admin-guards` | `tsc --noEmit` (post-guard) | verified live: 0 errors |
| 2026-10-19 | `security/interim-admin-guards` | unit suite (`npm run test:unit`) | verified live: exit 0 |
| 2026-10-19 | `security/interim-admin-guards` | `tests/admin-route-guards.test.ts` (new) | verified live: 4/4 pass |
| 2026-10-19 | `security/interim-admin-guards` | Firestore rules emulator via isolated `tests/rules` package (firebase 11.10.0 + RUT 4.0.1) | verified live: **11/11 pass**, exit 0 (Java 21.0.12.1, emulator standard edition) |
| — | — | Vercel region `cpt1` → `cle1` before/after latency | **not run** (requires a preview deployment; no Vercel access from the agent). Record p50/p95/p99 for `/api/wallet/balances` and a browse route, same commit, both regions. |
| 2026-10-19 | `refactor/firebase-sdk-alignment` | `npm ls @firebase/app --all` | verified live: **single `0.13.2`**, no `0.14.13`; umbrella `firebase@11.10.0` supplies `@firebase/auth@1.10.8` / `@firebase/firestore@4.8.0` |
| 2026-10-19 | `refactor/firebase-sdk-alignment` | lockfile diff | verified: removing the 3 direct modular deps = **-176 lines**; npm then left `@firebase/app` nested under `firebase`, so top-level SDK packages failed with `Module not found: @firebase/app`. `npm dedupe` hoisted `app/auth/firestore/component/logger/util/webchannel-wrapper` and removed duplicate copies with **no version changes** (net lock -1,380 lines). |
| 2026-10-19 | `refactor/firebase-sdk-alignment` | `tsc --noEmit` | verified live: 0 errors |
| 2026-10-19 | `refactor/firebase-sdk-alignment` | unit suite (`npm run test:unit`) | verified live: **514/514 pass**, exit 0 |
| 2026-10-19 | `refactor/firebase-sdk-alignment` | `next build` @ `--max-old-space-size=4096` | verified live: `next build` exit 0, **951.6 s** (limit 2,700 s), **no OOM**. Sourcemap guard exits 1 locally because `SENTRY_AUTH_TOKEN/ORG/PROJECT` are absent - intended fail-closed behavior; confirm on the preview/Vercel where the creds exist. |
| 2026-10-19 | `refactor/firebase-sdk-alignment` | Firestore rules emulator (isolated package) | verified live: **11/11 pass**; app `firebase` = tests/rules `firebase` = **11.10.0** |
| ? | ? | SDK alignment preview smoke (login, wallet, payment sheet, logout) | **not run** (needs a preview deployment and user-run smoke) |
