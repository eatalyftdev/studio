# EataLyft Capacity Model — Phase 0 Baseline

Status: **draft for approval**. No runtime change has been made from this document.
Owner: platform. Last updated: 2026-10-19.

Verification labels used throughout:

| Label | Meaning |
| --- | --- |
| **[LIVE]** | Observed against the real project/service during this work. |
| **[CODE]** | Read directly from this repository (file:line or endpoint). |
| **[DOC]** | Taken from the vendor's current documentation (URL cited). |
| **[TEST]** | Verified in a test or emulator run. |
| **[EST]** | Arithmetic/assumption, not yet measured. Needs a load run. |
| **[GAP]** | Known unknown or unverified capability. Blocks sign-off. |

---

## 1. What "5,000+" means here

"5,000+ users" is ambiguous. This model commits to a concrete reading and rejects the others until the user says otherwise:

**Adopted definition:** **5,000 concurrently active sessions at peak**, where "active" means a session that issued at least one request in the preceding 60 seconds, sustained for 15 minutes, with a 10× design headroom (i.e. the system should not degrade until ~50,000 concurrent sessions). This is a load target, not a registration count.

Rejected readings (do not size against these):

- 5,000 total registered accounts — irrelevant to capacity; that volume is already exceeded by any real launch.
- 5,000 requests/second — 100× beyond the adopted peak RPS and not supported by the current stack without an architecture change.
- 5,000 payments/day — a business-volume metric, useful for Firestore cost, not for concurrency.

**Derivation (per-user assumption → RPS) [EST]:**

Each active session is assumed to issue **1 request every 12.5 s** (a mix of
navigation, background polling and data refresh), i.e. **4.8 requests/minute**.

```
RPS = 5,000 sessions × 4.8 req/min ÷ 60 s = 400 RPS   (sustained peak)
Burst = 400 × 3 for 60 s = 1,200 RPS                  (launch / push / match-day)
10× headroom target = 4,000 RPS sustained / 12,000 burst
```

Split: ~40% public (static + SSR + public API), ~60% authenticated. Of the
authenticated traffic, roughly 90% is read-only (feeds, wallet balance, trip
lookups) and 10% is writes (booking, message, validation).

**Traffic consequences [EST]** (full assumption table in §3):

| Metric | Adopted peak | 10× headroom |
| --- | --- | --- |
| Concurrent active sessions | 5,000 | 50,000 |
| Browse/read API RPS | 400 | 4,000 |
| Burst RPS (60 s) | 1,200 | 12,000 |
| Payment initiations/min | 100 | 1,000 |
| Payment webhooks/min | 200 | 2,000 |
| SSR page requests/min | 3,000 | 30,000 |

If the intended meaning is different, stop and correct §1 before any optimization work — every number downstream depends on it.

---

## 2. Proposed SLOs (numeric, for approval)

These are the targets the load harness will assert. They are intentionally stricter than "it works" and are measured at the CDN edge for public routes and at the function boundary for API routes.

### 2.1 Public / browse

| SLI | Target | Window |
| --- | --- | --- |
| LCP (mobile, p75) | < 2.5 s | 28 days |
| CLS (p75) | < 0.10 | 28 days |
| INP (p75) | < 200 ms | 28 days |
| SSR HTML TTFB (p95) | < 600 ms | 7 days |
| Static asset error rate | < 0.1% | 7 days |

### 2.2 API

| SLI | Target | Notes |
| --- | --- | --- |
| Read API latency p95 | < 300 ms | per route, warm |
| Read API latency p99 | < 800 ms | |
| Write API latency p95 | < 600 ms | non-payment writes |
| 5xx rate (all API) | < 0.5% | 5-minute windows |
| Availability (browse/read) | 99.5% monthly | |
| Availability (wallet/payment) | 99.9% monthly | fail-closed, never fail-open on money |

### 2.3 Money path (hard gates)

| SLI | Target | Consequence of breach |
| --- | --- | --- |
| `POST /api/payments/initiate` p95 | < 1.5 s | p99 < 3 s |
| Webhook handling p95 | < 1 s | must always return 2xx after durable write |
| Double-charge incidents | **0** | release blocker |
| Lost credits (provider success, no wallet credit) | **0** | release blocker |
| Duplicate webhook → duplicate credit | **0** | release blocker |
| Out-of-order webhook → wrong terminal state | **0** | release blocker |
| Wallet balance negative after concurrent debits | **0** | release blocker |

### 2.4 Dependency degradation

| Failure | Required behaviour |
| --- | --- |
| Redis unavailable | Fail open for cache/rate-limit; never block payment correctness. No 5xx from Redis alone. |
| Supabase (sync/email) unavailable | Payment still completes in Firestore; sync retried; no user-visible failure. |
| Payment gateway 429/5xx/timeout | Bounded retry + fallback exactly once; no double charge; 502/503 surfaced. |
| Firestore latency spike | Read p95 may rise; write correctness preserved; no unbounded retry storm. |

---

## 3. Traffic model and assumptions

All values below are **[EST]** until the baseline run in `docs/PERF-LOG.md` replaces them.

| Assumption | Value | Rationale |
| --- | --- | --- |
| Active session issues a request every | 12.5 s | mix of polling, navigation, background refresh |
| Requests per active session per minute | 4.8 | 60 / 12.5 |
| Peak RPS at 5,000 active | 400 | 5,000 × 4.8 / 60 |
| Peak-to-average burst factor | 3× for 60 s | launch, push notification, match-day |
| Authenticated share of traffic | 60% | browse is public, wallet/trips are authed |
| Payment conversion per active session | 2% per 10 min | concert/travel spike |
| Webhook-to-initiate ratio | 2:1 | retries + status callbacks |
| SSR share of page requests | 35% | rest is static/CDN |
| Average API response payload | 8–40 KB | 40 KB cap for list endpoints |

**Cost math at peak [EST]:**

- Firestore reads: 400 RPS × 60% authed × ~6 docs/request ≈ **1,440 reads/s**.
- Firestore writes: ~1,200 writes/min from payments + ~2,000/min from trips/messages/audit ≈ **53 writes/s**; concentrated on a small set of documents.
- Upstash commands: 400 RPS × ~1.5 commands ≈ **600 cmd/s**; at peak for 15 min = **540k commands per spike** — already > the entire free-tier monthly allowance (§4.3).
- Vercel function invocations: ~250 RPS dynamic ≈ **15k/min**.

The two numbers that dominate the design are therefore **Firestore hot-document writes** and **Upstash command volume**, not raw RPS.

---

## 4. Platform limits (verified from current docs)

### 4.1 Vercel

| Limit | Hobby | Pro / Enterprise | Source |
| --- | --- | --- | --- |
| Function memory / CPU | 2 GB / 1 vCPU (fixed) | 2 GB / 1 vCPU default, up to 4 GB / 2 vCPU | [functions/limitations](https://vercel.com/docs/functions/limitations) |
| Max duration | 300 s (default and max) | 300 s default, 800 s max, 1800 s beta | [functions/limitations](https://vercel.com/docs/functions/limitations) |
| Concurrency | auto-scale to 30,000 | auto-scale to 30,000 (Ent 100k+) | [concurrency-scaling](https://vercel.com/docs/functions/concurrency-scaling) |
| Burst concurrency | 1,000 concurrent executions per 10 s, per region; excess → `503 FUNCTION_THROTTLED` | same | [concurrency-scaling](https://vercel.com/docs/functions/concurrency-scaling) |
| Cron jobs per project | 100 | 100 | [limits](https://vercel.com/docs/limits) |
| Build time per deployment | 45 min | 45 min | [limits](https://vercel.com/docs/limits) |
| Hobby commercial use | **not permitted** (fair use) | permitted | [plans/hobby](https://vercel.com/docs/plans/hobby) |
| Runtime log retention | 1 hour | 1 day | [plans/hobby](https://vercel.com/docs/plans/hobby) |

Consequences: the current Hobby-class 300 s cap and 2 GB function ceiling are hard stops for PDF generation and any long batch. Hobby is also non-commercial — production commerce requires Pro regardless of load.

> **Sizing rule: size recommendations are stated for Vercel Pro, not Hobby.**
> Vercel's Hobby plan is licensed for non-commercial personal use only
> ([plans/hobby](https://vercel.com/docs/plans/hobby)); a real-money payments
> platform may not run on it. Every "fits / does not fit" verdict in §7 assumes
> **Pro** (4 GB / 2 vCPU option, configurable `maxDuration`, sub-daily crons,
> commercial use permitted). Anything run on Hobby today is a prototype, not a
> production capacity number.

**Note:** Vercel Hobby cron frequency is daily; the repository's `vercel.json` schedules four crons. Any schedule more frequent than daily requires Pro. The same file pins `"regions": ["cpt1"]` (Cape Town) — see §4.8 for why that is far from the `us-central1` Firestore.

### 4.2 Firestore

| Limit | Standard edition | Enterprise edition | Source |
| --- | --- | --- | --- |
| Max document size | 1 MiB | 1 MiB (Native mode; 16 MiB MongoDB compatibility) | [quotas](https://cloud.google.com/firestore/quotas), [editions](https://docs.cloud.google.com/firestore/native/docs/editions-overview) |
| Max API request size | 10 MiB | 10 MiB | [quotas](https://cloud.google.com/firestore/quotas) |
| Transaction lifetime | 270 s, 60 s idle expiry | 270 s, 60 s idle expiry | [quotas](https://cloud.google.com/firestore/quotas) |
| Field transforms per doc / commit | 500 | 500 | [quotas](https://cloud.google.com/firestore/quotas) |
| Composite indexes | 200 unbilled / 1,000 billed | same | [quotas](https://cloud.google.com/firestore/quotas) |
| Index entries per document | 40,000 | 40,000 | [quotas](https://cloud.google.com/firestore/quotas) |
| Concurrent realtime connections per DB | 1,000,000 (soft) | 1,000,000 (soft) | [best-practices](https://firebase.google.com/docs/firestore/best-practices) |
| Sustained writes to one document | contention above ~1 write/s; **soft**, removed as a documented hard rule | Enterprise handles bursty traffic up to **8× Standard** | [best-practices](https://firebase.google.com/docs/firestore/best-practices), [editions](https://docs.cloud.google.com/firestore/native/docs/editions-overview) |
| Free tier | 50k reads / 20k writes / day | 50k read units / 40k write units / day | [quotas](https://cloud.google.com/firestore/quotas) |

**The per-document rule is the one that matters.** It is no longer documented as a hard 1/s limit, but Google still warns that sustained writes to a single document cause contention and latency; the guidance is to shard hot counters. Treat **>1 write/s to one document as an architectural smell**, not a quota error.

**Our live database is STANDARD edition, not Enterprise** (verified read-only
2026-10-19: `(default)`, FIRESTORE_NATIVE, STANDARD, `us-central1`, PESSIMISTIC
concurrency). The "8× burst" advantage in the table above therefore **does not
apply** to us. Capacity planning must use the Standard-edition contention
characteristics.

#### 4.2.1 What PESSIMISTIC concurrency means for hot-document contention

Our database's `concurrencyMode` is **PESSIMISTIC** (verified 2026-10-19). Unlike
OPTIMISTIC (read-then-commit, abort-and-retry on conflict), pessimistic
transactions **acquire locks on the documents they touch as they read them**, and
contending transactions **queue** behind the lock.

Consequences for wallet / trip / counter writes (§5.4, §6 #1):

| Effect | OPTIMISTIC | PESSIMISTIC (ours) |
| --- | --- | --- |
| Contention shows up as | `ABORTED` conflict → client retries | **lock wait → queueing**, then `ABORTED` (timeout) if the lock is not obtained in time |
| Single hot-doc ceiling | retry-amplified | ≈ `1 / (lock hold time)` — e.g. 50–150 ms hold → **~7–20 ops/s** on one document **[EST]** |
| Latency shape | smooth until conflict rate rises | **p99 grows before throughput caps**; the tail is queue wait, then a hard timeout |
| Deadlock | possible | possible — two txns locking `{walletA, walletB}` in opposite order → one aborts |

Practical implications for the money path:

- **Safety improves, availability worsens.** Serialized access makes "balance never
  negative" easier to guarantee, but a burst on a single wallet becomes
  **timeouts** (`ABORTED`/deadline) rather than clean conflicts — the client sees a
  failure and retries, adding contention (a positive feedback loop).
- **Idempotency is now load-bearing, not a nicety.** A retry of a timed-out attempt
  must hit the existing `payment_attempts` idempotency document and be cheap (no
  new writes). This is already the design; pessimistic mode raises its importance.
- **Consistent lock ordering is required for transfers.** `/api/wallet/transfer`
  locks sender + recipient; lock them in a fixed order (e.g. sort by document
  path) so concurrent opposite-direction transfers cannot deadlock.
- **The Stage 1 `wallet-contention` test must assert lock behaviour, not only the
  final balance:** N concurrent debits → no negative balance **and** an observed
  timeout/retry count, with the retry path proven idempotent.

Mitigations to evaluate later — each needs a design note + approval, because these
are money-path changes: shard a hot balance across
`wallets/{id}/shards/{0..N-1}` and sum on read; per-seat / per-attempt documents; a
bounded in-process queue or Redis token (fail-open) to smooth arrival; and possibly
switching the database to OPTIMISTIC (a database-level setting — an infra change,
not a code change).

### 4.3 Upstash Redis

| Limit | Free | PAYG / Fixed | Source |
| --- | --- | --- | --- |
| Data size | 250–256 MB | 100 GB / plan cap | [billing](https://upstash.com/docs/redis/overall/billing) |
| Commands | **500K / month** | $0.20 / 100K | [billing](https://upstash.com/docs/redis/overall/billing) |
| Bandwidth | 10 GB / month | 200 GB free, then $0.03/GB | [billing](https://upstash.com/docs/redis/overall/billing) |
| Max commands/sec | 10,000 | 10,000 (16,000 at 100 GB+) | [pricing](https://upstash.com/docs/redis/overall/pricing) |
| Max concurrent connections | 10,000 | 10,000 | [limits increase](https://upstash.com/blog/limits-increase) |
| Max request size | 10 MB | 10 MB | [billing](https://upstash.com/docs/redis/overall/billing) |

Free tier is unusable for production at the adopted target: one 15-minute peak consumes the monthly command budget. Redis must be treated as an optimization/dependency-failure surface, never a correctness dependency (matches current `tests/redis-resilience.test.ts`).

### 4.4 Supabase (payments sync + email config only)

| Limit | Free (Nano) | Pro (Micro) | Source |
| --- | --- | --- | --- |
| Database size | 500 MB | 8 GB disk | [pricing](https://supabase.com/pricing) |
| RAM / CPU | shared, 500 MB | shared, 1 GB | [compute-and-disk](https://supabase.com/docs/guides/platform/compute-and-disk) |
| Direct connections | 60 | 60 | [compute-and-disk](https://supabase.com/docs/guides/platform/compute-and-disk) |
| Pooler clients | 200 | 200 | [compute-and-disk](https://supabase.com/docs/guides/platform/compute-and-disk) |
| Egress | 5 GB | 250 GB | [pricing](https://supabase.com/pricing) |
| Pausing | after 1 week inactivity | never | [pricing](https://supabase.com/pricing) |
| Realtime peak connections | 200 | 500 | [billing](https://supabase.com/docs/guides/platform/billing-on-supabase) |

Serverless + direct Postgres connections is the classic failure: N function instances × M connections exhausts 60 quickly. All server-side access must go through the pooler with short-lived clients (already the convention: `persistSession: false`).

### 4.5 Payment gateways

| Gateway | Published limit | Source | Status |
| --- | --- | --- | --- |
| Notch Pay | `429` + `Retry-After`; response headers expose `X-RateLimit-Limit/Remaining/Reset` (docs example shows `100`, **not a plan guarantee**) | [api-reference](https://developer.notchpay.co/api-reference), [errors](https://developer.notchpay.co/api-reference/errors) | **[GAP]** obtain the actual account limit from Notch Pay before sizing the payment storm |
| MeSomb | Per-application daily/monthly transaction caps and allowances; no published RPS | [application limits](https://docs.mesomb.com/introduction/application-statuses-and-limits) | **[GAP]** confirm the sandbox and production caps per application |

Both must be treated as **unknown-throughput dependencies**. The architecture already assumes this (circuit breaker, fallback, idempotent reference); the capacity model must not assume headroom beyond `429` handling.

### 4.6 Free-tier ceilings (current setup: everything on a free plan)

Every service below is currently free-tier. These are **hard ceilings**, not
performance characteristics — a load test against them measures the quota, not
the architecture.

| Service | Free ceiling | What it means for this app | Source |
| --- | --- | --- | --- |
| Firestore (Standard) | 1 GiB stored · **50,000 reads/day** · **20,000 writes/day** · 10 GiB egress/month · exactly one free DB per project | 20,000 writes/day ≈ **0.23 writes/s average**. One busy day of payments + messages + status updates exhausts it; writes then fail until the daily reset (midnight PT). | [quotas](https://cloud.google.com/firestore/quotas) |
| Supabase (Free / Nano) | 500 MB DB · 5 GB egress · shared 500 MB RAM · 60 direct / 200 pooler conns · 200 realtime peak · 2M realtime msgs · **paused after 7 days inactivity** · max 2 active projects | Pause kills the payments sync and email config without warning; 500 MB is small for a sync mirror. | [pricing](https://supabase.com/pricing), [billing](https://supabase.com/docs/guides/platform/billing-on-supabase) |
| Upstash Redis (Free) | **500K commands/month** · 250 MB · 10 GB bandwidth · 10k cmd/s | One 15-minute peak at 600 cmd/s consumes the whole monthly budget (§4.3). After that Redis rate-limits and the app must fail open. | [billing](https://upstash.com/docs/redis/overall/billing) |
| Vercel Hobby | 1M invocations · 4 CPU-hrs · 360 GB-hrs · 100 GB fast data transfer · 1M CDN requests · 45-min builds · 100 deploys/day · **daily crons** · **non-commercial** · 1-hour log retention | CPU-hour and data-transfer caps are the first to bite under real traffic; no commercial license. | [plans/hobby](https://vercel.com/docs/plans/hobby), [limits](https://vercel.com/docs/limits) |

**Order in which the free tier breaks as traffic grows:** (1) Firestore daily
write quota → (2) Upstash monthly command cap → (3) Vercel CPU-hours /
data-transfer and non-commercial terms → (4) Supabase inactivity pause. None of
these are architecture limits; they are billing limits.

### 4.7 Minimum paid upgrades before a real-money launch

These are the **minimums** to run legally and without quota failure. They are not
a capacity guarantee — Stage 2 load results decide whether more is needed.

| Service | Minimum | Why | Rough cost |
| --- | --- | --- | --- |
| Vercel | **Pro** | Commercial use permitted; configurable `maxDuration`; sub-daily crons; 1-day logs. | ~$20 / user / month |
| Firestore | **Enable billing (Blaze)** | Removes the 50k/20k daily caps; pay per operation. Also required for >200 indexes if we add them. | usage-based |
| Supabase | **Pro** | No inactivity pausing; 8 GB disk; backups; 250 GB egress. | from $25 / month (incl. one Micro) |
| Upstash Redis | **PAYG or Fixed ≥ 250 MB** | Command headroom + a monthly budget cap so it rate-limits instead of billing. | from $10 / month (or $0.20 / 100K cmds) |
| Gateways | **Production approval + documented limits** | Notch Pay/MeSomb live keys and confirmed throughput. | n/a |

Do not upgrade anything until Stage 1 (emulator, §8) is green; upgrades change the
cost picture, not the correctness picture.

### 4.8 Function region and user latency (`us-central1` + Cameroon)

**Current configuration (verified 2026-10-19):** `vercel.json` sets
`"regions": ["cpt1"]` — functions execute in **Cape Town (`af-south-1`)**. Firestore
is in **`us-central1` (Iowa)**. Those two are on opposite sides of the Atlantic
(~13,000 km, roughly 200–250 ms RTT per Firestore round trip) **[EST]**.

Vercel exposes 19 compute-capable regions ([regions](https://vercel.com/docs/regions));
the default is `iad1`. The regions closest to `us-central1` are **`cle1`
(Cleveland, `us-east-2`)** and **`iad1` (Washington, `us-east-1`)** — roughly 10–15 ms
and 15–20 ms to `us-central1` respectively **[EST]**.

**Why region-to-Firestore distance dominates:** every dynamic request performs
several Firestore round trips (payment/initiate 4–8, webhook 3–8, wallet balances
2–8 — §5). The cost is `user→region` (once) `+ region→Firestore × N` (N round
trips). With N = 4–8 the per-round-trip term dominates the one-time user leg.

| Function region | ≈ region→`us-central1` RTT | ≈ Cameroon user→region **[EST]** | 6-query request, Firestore leg **[EST]** |
| --- | --- | --- | --- |
| `cpt1` (current) | 200–250 ms | 90–140 ms | **1.2–1.5 s** |
| `cdg1` / `fra1` | 100–130 ms | 70–110 ms | 0.6–0.8 s |
| **`cle1` (recommended)** | 10–15 ms | 130–170 ms | **0.06–0.09 s** |
| `iad1` (Vercel default) | 15–20 ms | 140–180 ms | 0.09–0.12 s |

**Recommendation:** run functions in **`cle1`** (failover `iad1`) and keep Firestore
in `us-central1`, so each Firestore round trip costs ~10 ms instead of ~200 ms.
Cameroon users pay a one-time ~30–60 ms more on the region leg than with `cpt1`,
but save hundreds of milliseconds per request because every Firestore hop is ~15×
faster. Mitigate the Africa leg with CDN caching, fewer sequential queries, and
ETag / conditional requests (§6 #5, #8).

**Caveats:** every latency figure above is **[EST]**, not measured (Stage 2
measures the real numbers). Moving a live Firestore database between regions is not
supported, so `us-central1` is effectively fixed — the function region is the knob.

**Plan constraints (verified 2026-10-19, Vercel docs):** Hobby allows a **single**
function region; Pro allows up to **5 regions**; **`functionFailoverRegions` is
Enterprise-only** for the Node.js runtime. So the requested `cle1` + `iad1`
*failover* is **not available on Hobby or Pro** — on our current plan the change is
"set the single region to `cle1`", and automatic failover waits for Enterprise. A
Pro multi-region setup (`cle1` + `iad1` as **primaries**) is possible but not
recommended while Firestore is single-region: requests routed to the far region pay
the cross-region round trip.

**Staged rollout (approved):** (1) verify in a preview, (2) record before/after
latency in `docs/PERF-LOG.md`, (3) propose the production change. The agent cannot
deploy or read Vercel logs, so steps 1–2 need the user's Vercel access; the rows are
pre-created in `PERF-LOG.md`.

**Realtime engine placement (Socket.IO).** Vercel Functions now serve WebSockets
natively (public beta, all plans, Fluid Compute), but a connection is **pinned to
one instance**, is forcibly closed at the function duration (300 s Hobby / 800 s
Pro), and cross-instance fan-out needs an external store (Redis). For this app:

- **Run the Socket.IO engine in the same region as Firestore (`cle1`/`iad1`)**, not
  `cpt1`. Every socket event does Firestore work; co-locating makes that ~10 ms
  instead of ~200 ms.
- Cameroon clients pay ~130–180 ms to reach that region per connection — acceptable
  for realtime deltas, because the expensive part (Firestore) is local to the
  server.
- Use **Redis (Upstash) pub/sub** for cross-instance fan-out, and **client
  reconnect + state resync** (connections are forcibly closed at max duration).
- For production, prefer a **dedicated persistent Node host** (Railway/Fly/Render/
  VM) co-located in `us-east-1`/`us-east-2`, or a managed realtime service; treat
  the Vercel WebSocket beta as viable for the prototype only.

---

## 5. Request inventory and per-request cost

Derived from the route table (§29), the route handlers, and the Firestore usage audit. Counts are **estimated Firestore operations per request**; `—` means no Firestore access.

### 5.1 Public / unauthenticated

| Route | Cost driver | Reads [EST] | Writes [EST] | External |
| --- | --- | --- | --- | --- |
| `/` and marketing pages | SSR + static | 0–4 | 0 | — |
| `/api/trips/search` (and trip list pages) | indexed query per origin/destination/date | 5–30 | 0 | — |
| `/api/trips/[id]` | trip + agency + seats | 3–10 | 0 | — |
| `/api/bus/manifests/.../verify` (public view) | manifest doc + items | 1 + N | 0 | — |
| `/api/promotions/feed` | active promos query | 2–15 | 0 | — |
| `/api/fx/rates` | cached; on miss 1 doc | 0–1 | 0–2 | FX provider (cron) |
| `/api/auth/check-phone`, `check-email` | indexed lookup | 1 | 0 | — |
| `/api/auth/otp/request` | rate-limit + OTP doc | 1–3 | 1–2 | SMS provider |

### 5.2 Authenticated — reads

| Route | Cost driver | Reads [EST] | Notes |
| --- | --- | --- | --- |
| `/api/auth/me` | user doc + role collection | 2–4 | called on bootstrap; hot |
| `/api/wallet/balances` | wallet docs + FX | 2–8 | hot; polling client |
| `/api/bookings` (list) | per-user query, unpaginated risk | 10–100+ | fan-out with trip/agency joins |
| `/api/transactions` (list/status) | per-user query | 5–50 | unpaginated risk |
| `/api/notifications` | per-user query | 5–50 | polling candidate |
| `/api/agency/...` dashboards | agency-scoped aggregation | 20–300+ | largest fan-out; multiple collections |
| `/api/admin/users/search` | prefix/collection scan | 10–500+ | admin only; must be paginated |

### 5.3 Authenticated — writes (non-payment)

| Route | Cost driver | Writes [EST] | Contention |
| --- | --- | --- | --- |
| `/api/trips/update-status` | trip doc + seat/booking updates | 1–5 | per-trip doc |
| `/api/bookings` create | booking + seat + trip counters | 3–8 | **per-trip counter** |
| `/api/bus/manifests` POST | manifest + N item docs + chunked PDF | 1 + N + chunks | new docs, no contention |
| `/api/agency/validate-ticket` | ticket + validation audit | 2–3 | per-ticket |
| `/api/messages` / notifications | message + per-recipient fan-out | 1 + N | **fan-out** |
| `/api/promotions` create | promo + audience | 2–5 | low |

### 5.4 Money path

| Route | Cost driver | Reads [EST] | Writes [EST] | External |
| --- | --- | --- | --- | --- |
| `POST /api/payments/initiate` | payment_request + idempotency + transaction + attempt | 4–8 | 3–5 | gateway HTTP |
| `POST /api/webhook/notchpay` | signature + idempotency + transaction + wallet tx | 3–6 | 4–8 | — |
| `POST /api/webhook/mesomb` | same | 3–6 | 4–8 | — |
| `POST /api/wallet/transfer` | sender + recipient + PIN + transaction | 4–8 | 4–8 | — |
| `POST /api/wallet/credit` / `debit` | wallet tx + wallet doc | 2–4 | 2–4 | — |
| `/api/payments/status` | transaction poll | 1–3 | 0 | — |

**Hot documents** (evidence: code review of wallet and payment flows): wallet balance docs, `payment_attempts` idempotency docs, trip seat counters, per-user notification/feed docs, and any `counters/*` document. At 100 payments/min these are fine; at a launch burst or a bus with 60 seats booked in 30 seconds they are not.

---

## 6. Top-10 bottlenecks, ranked

Ranked by (impact on adopted target) × (likelihood). Every item is **code-reviewed only** unless labelled otherwise — none has been load-tested yet.

| # | Bottleneck | Why it breaks first | Evidence | Fix direction (not approved yet) |
| --- | --- | --- | --- | --- |
| 1 | **Firestore hot-document write contention** | Wallet balances, trip seat counters, idempotency and counter docs take many writes per second under burst; under **PESSIMISTIC** concurrency (§4.2.1) contention becomes **lock waits and then timeouts**, not clean aborts — p99 rises and retries add load | **[CODE]** transaction-based wallet/trip writes; **§4.2 / §4.2.1** | Sharded counters, per-attempt/per-seat docs, aggregate on read, fixed lock ordering, reservation TTL |
| 2 | **Supabase connection exhaustion** | Serverless instances × direct connections > 60; payments sync is in the request path | **[CODE]** payment sync + Supabase clients; **§4.4** | Pooler only, per-instance singleton, bounded concurrency, queue async |
| 3 | **Upstash free-tier exhaustion** | 500K commands/month is consumed by one 15-min peak; free DB rate-limits, and the app must still work | **[DOC]** §4.3; **[CODE]** `tests/redis-resilience.test.ts` | Pro/PAYG plan, budget alert, strict fail-open, reduce per-request commands |
| 4 | **Gateway throughput + retry storms** | Notch Pay/MeSomb limits are unpublished; retries amplify load and risk duplicate attempts | **[DOC]** §4.5; **[CODE]** `payments/router.ts`, `circuit-breaker.ts` | Confirm limits; cap retries; per-provider concurrency semaphore; jittered backoff |
| 5 | **Unbounded / fan-out Firestore queries** | Admin lists, agency dashboards, notifications and booking lists read N docs per request and grow with data | **[CODE]** route audit (§5.2–5.3) | Cursor pagination + hard limits; denormalized read models; avoid per-item joins |
| 6 | **Vercel duration/memory ceiling** | PDF generation, batch reminders, and any sequential N-item job approach 300 s / 2 GB on Hobby | **[DOC]** §4.1; **[LIVE]** prior 4096 MB build OOM | Chunk work, stream, move to queue/worker; Pro plan with explicit `maxDuration` |
| 7 | **In-process state across instances** | Circuit breaker, caches, in-memory rate limits are per-instance; horizontal scale makes them inconsistent; cold starts reset them | **[CODE]** `src/lib/payments/circuit-breaker.ts`, rate-limit helpers | Shared Redis state (with fail-open), or accept per-instance semantics explicitly |
| 8 | **Realtime vs serverless** | Vercel functions cannot hold long-lived sockets; clients fall back to polling, multiplying request volume per session | **[CODE]** socket.io/websocket layer + polling fallback | Dedicated realtime service/provider; adaptive poll backoff; ETag/cond. requests |
| 9 | **Cold starts + function bundle** | Large admin SDK + route graph increases init time; burst scaling starts many cold instances at once | **[LIVE]** build/route analysis; **[CODE]** Next config | Trim imports per route, `optimizePackageImports`, keep hot routes warm, split runtimes |
| 10 | **Unauthenticated / shared-secret admin surfaces** | Amplification and abuse: cheap unauthenticated writes can consume Firestore/gateway quota; `ADMIN_SECRET` widens blast radius | **[CODE]** `/api/admin/db-setup`, `/api/admin/email-templates`, `/api/admin/migration-status`, `/api/admin/users/search`, `/api/admin/whatsapp/broadcast`; `verifyToken`/`requireAdmin` accept `ADMIN_SECRET` | Remove/disable in production, require Firebase admin claim, rate-limit, audit |

**Also blocking, but correctness rather than throughput:** Firestore rules are not deployed, Supabase grants/migration order are unapplied, and `service_role` is denied on most tables. Under load these become outages, not slow paths. Tracked in §9.

---

## 7. Capacity verdict at the adopted target

| Layer | Verdict | Basis |
| --- | --- | --- |
| Vercel compute | **Conditional pass** at 400 RPS, **fail** on Hobby for duration/commercial use | 30k concurrency is ample; 300 s/2 GB and Hobby terms are the constraints |
| Firestore reads | **Pass** if queries stay indexed and paginated | 1,440 reads/s is well inside the service; cost, not throughput, is the concern |
| Firestore writes | **At risk** | 53 writes/s aggregate is fine; concentration on wallet/trip/counter docs is not — PESSIMISTIC mode turns that concentration into lock-wait timeouts (§4.2.1) |
| Function region | **At risk** | `cpt1` (Cape Town) is ~200–250 ms per Firestore round trip to `us-central1`; move to `cle1` (§4.8) |
| Upstash | **Fail on free tier** | monthly command budget < one peak |
| Supabase | **At risk** | 60 direct / 200 pooled connections; payment sync in request path |
| Gateways | **Unknown** | limits unpublished; must be confirmed |
| Realtime | **At risk** | serverless hosting + polling amplification |

**Bottom line:** the stack can plausibly serve 5,000 concurrent sessions for browse/read after three changes (Redis plan, Supabase pooling, query pagination). It cannot be *certified* until the hot-write paths and gateway limits are measured. Money-path certification requires the Stage 1 correctness gates in §8 plus the §2.3 gates.

These verdicts assume the **minimum paid tiers in §4.7**. On the current free
plans the system fails on **quota**, not architecture, long before 5,000
sessions: Firestore's 20k writes/day and Upstash's 500k commands/month are the
first ceilings (§4.6).

---

## 8. Test plan (staged — emulator first)

Because every dependency is on a free tier (§4.6), **high-volume load must not run
against any cloud service**: the numbers would measure the quota, not the
architecture. Testing is therefore staged.

### Stage 1 — Firebase emulator (no cloud quota used)

The primary correctness and race testing happens against the Firestore emulator,
locally or in CI. Nothing here touches a paid or free cloud quota.

| Test | What it proves | Where |
| --- | --- | --- |
| Webhook replay (duplicate / out-of-order / delayed / malformed / bad-signature) | §2.3 no duplicate credit, correct terminal state, signature rejection | `tests/rules` + new emulator spec |
| Double-charge race (two concurrent `initiate` for one request) | one attempt key, one transaction, no double charge | emulator spec |
| Wallet contention (N concurrent debits on one wallet) | no negative balance, no lost credit | emulator spec |
| Membership + route rules | §9 client-SDK paths allowed/denied as intended | `tests/rules/firestore.rules.test.ts` |
| Redis/Supabase/gateway failure injection | §2.4 fail-open / fail-closed behaviour | unit + emulator |

Command: `firebase emulators:exec --only firestore "npm run test:unit && <emulator specs>"`.
**Requires a JRE** — see §9.6.

### Stage 2 — separate staging project, sandbox gateways, short run

Only for **latency sanity**, on a **dedicated staging Firebase project** with
**sandbox gateway keys**, loaded from a gitignored `.env.staging`. Small and
short: a few hundred VUs for a few minutes, never the full 5,000-VU profiles.
The purpose is to catch pathological latency (cold starts, N+1 reads), not to
prove the 5,000 target.

| Scenario | Stage 2 shape | Asserts |
| --- | --- | --- |
| `browse` | `LOAD_PEAK_VUS=200`, 5 min | p95/p99 sanity |
| `authed-mix` | `LOAD_PEAK_VUS=200`, 5 min | error rate, auth path |
| `payment-storm` | `LOAD_PEAK_VUS=20`, sandbox | initiate path reachable, no dup attempt docs |
| `webhook-replay` | fixtures only | §2.3 gates on a real deployment |
| `wallet-contention` | 10 VUs shared | no negative balance |

The full 5,000-VU / 10×-headroom profiles in `load/scenarios/*.js` are the
**Stage 3** target and may only run once each dependency is on a paid plan that
can absorb them. **Never run any load against production.**

Each Stage 2 run writes a row to `docs/PERF-LOG.md` with: commit, environment,
scenario, VUs/duration, RPS, p50/p95/p99, error rate, dependency counters, and
verdict — clearly marked "staging, free-tier, quota-bound".

---

## 9. Unknowns that block certification

Resolved this round:

- **~~Project/database identity~~ — RESOLVED.** Project is
  `studio-5970129460-290fb`; database is `(default)` (only database on the
  project), STANDARD edition, `us-central1`, PESSIMISTIC concurrency. Verified
  read-only 2026-10-19. `eatalyft237` is not used. `ARCHITECTURE.md` READ FIRST +
  §30 corrected.
- **~~Peak traffic definition~~ — RESOLVED.** 5,000 concurrent active sessions,
  10× headroom (§1); SLOs in §2 approved as starting values.
- **~~Plan reality~~ — RESOLVED.** All services are on free tiers (§4.6).

Still open:

1. **Vercel production env vars are unverified from here.** The agent cannot read
   Vercel env (CLI logged out, repo not linked). The user must confirm, in the
   Vercel dashboard, that `FIREBASE_PROJECT_ID=studio-5970129460-290fb` and
   `FIREBASE_DATABASE_ID` is unset or `(default)` in **Production**. No rules or
   other Firebase deploy happens until this is confirmed.
2. **Actual Notch Pay and MeSomb account limits** (and whether staging keys are
   sandbox).
3. **Which paid tier** each service moves to at launch (§4.7 gives minimums).
4. **Rules deployment**: never deployed; stays Phase 1, gated on (1).
5. **No data split to check**: the service account exists only for
   `studio-5970129460-290fb`; there are no credentials for `eatalyft237`, so it
   cannot be queried. All source references to it are gone (only doc history and
   a static-scan test remain).
6. **~~Emulator cannot run locally~~ — RESOLVED.** `Microsoft.OpenJDK.21`
   (openjdk 21.0.12.1 LTS) installed via winget; the Firestore emulator now boots
   locally (`Firestore Emulator was started in standard edition`). The CI emulator
   job remains the formal gate.
7. **~~Rules-test dependency misalignment~~ — RESOLVED (isolated).** The app
   keeps `firebase@11.10.0` plus newer **modular** `@firebase/*` types; the compat
   layer used by the rules suite therefore saw a different app singleton
   (`Service firestore is not available`, 0/11). Fix: `tests/rules/package.json`
   pins `firebase@11.10.0` + `@firebase/rules-unit-testing@^4.0.1` with its **own
   `node_modules`**; `npm run test:rules` now passes **11/11** locally and CI runs
   `npm ci --prefix tests/rules`. No app SDK version changed. The root
   `@firebase/rules-unit-testing` devDependency was removed. A separate proposal
   covers removing the unused modular packages (see
   `docs/FIREBASE-SDK-ALIGNMENT-PROPOSAL.md`).
8. **Function-region mismatch.** `vercel.json` pins `regions: ["cpt1"]` while
   Firestore is `us-central1` (§4.8); recommended move to `cle1` — a
   production-affecting infra change, recommended but **not** applied.

---

## 10. Recommended next step

1. ~~Answer §9.1 (project/database) and §1 (peak definition).~~ **Done** —
   identity verified, docs corrected, target = 5,000 sessions (§1).
2. **Unblock the rules test** (§9.7): decide the Firebase dependency alignment so
   `npm run test:rules` can pass (interim guards landed on
   `security/interim-admin-guards`).
3. Provide staging credentials + confirm sandbox gateways (§9.2), then run
   `browse` and `authed-mix` on the separate staging project to replace every
   **[EST]** in §3 with measured values.
4. Only then design fixes for bottlenecks #1, #2, #3 — each with a design note and
   re-measurement, per the master prompt (money path gated on your approval).
