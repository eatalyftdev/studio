# Firestore → Supabase Ledger Cutover Plan

**Status: PLAN ONLY — NOT EXECUTED.** No writer has been switched. Firestore is
still the sole system of record for every balance. This document exists because
`ARCHITECTURE.md §26` claimed the Postgres ledger was live; it is not.

## 0. Why this is required

`20261008_ledger_wallets.sql` defines a double-entry ledger and a
`wallet_transfer()` function. **Not one line of application code calls it.**
Meanwhile 34 files write to Firestore balances. Every claim of "ledger-backed"
behaviour in the architecture doc is aspirational.

## 1. Complete inventory of Firestore money writers

Every row below mutates a real balance. Nothing here reads from Postgres.

### 1a. Writers with `FieldValue.increment` on `wallets/{uid}.balance`

| # | Path | Operation | Notes |
|---|---|---|---|
| 1 | `src/app/api/wallet/transfer/route.ts:217-218` | P2P transfer, sender −(amount+fee), recipient +amount | Has PIN, idempotency, velocity caps. **Most complex and highest value at risk — port LAST (§4 Phase D, step 9).** |
| 2 | `src/app/api/wallet/credit/route.ts` | Admin credit | No fee/ledger entries today |
| 3 | `src/app/api/wallet/debit/route.ts` | Admin debit | No ledger entries today |
| 4 | `src/app/api/rides/complete/route.ts:65,84,85` | Driver + influencer + ADMIN_UID yield | 3-way split, one txn |
| 5 | `src/app/api/services/complete/route.ts` (11 inc) | Generic service completion payout | Splits by service type |
| 6 | `src/app/api/services/food/complete/route.ts:62,68,76,77` | Vendor subtotal + agent yield + promo creator + admin | **Promo-discount payout path** |
| 7 | `src/app/api/admin/withdrawals/[id]/route.ts:61` | Withdrawal reversal credit back | Firestore withdrawal is live doc |
| 8 | `src/lib/withdrawals/service.ts:257-279` | Reversal wallet credit + `transactions` doc | |
| 9 | `src/lib/parcels/service.ts` | Parcel delivery earnings | |
| 10 | `src/app/api/bus/book-trip/route.ts` (6 inc) | Ticket sale revenue + commission | |
| 11 | `src/app/api/hotels/book/route.ts` | Hotel booking payout | |
| 12 | `src/app/api/hotels/bookings/[id]/cancel/route.ts` | Booking refund | |
| 13 | `src/app/api/admin/collect-cash/route.ts` (7 inc) | Manual cash collection | |
| 14 | `src/app/admin/admin-actions.ts` (19 inc) | Admin console: influencer payout, shop creation, marketplace, agency, user creation | Long-lived batch writes |
| 15 | `src/lib/auth/wallet-service.ts:87` | Wallet top-up / signup grant | |
| 16 | `src/app/api/auth/signup/route.ts` | Welcome bonus | |

### 1b. Multi-currency sub-wallets (separate balance space!)

`src/lib/fx/wallets.ts` writes `wallets/{uid}.balances/{currency}.balanceMinor`
(lines 137-152 credit, 204-218 debit, 281-311 FX convert). **These are not the
same as `wallets/{uid}.balance`.** The ledger has one `balance_minor` per
account and no FX dimension. Porting requires either per-currency ledger
accounts or an FX-conversion journal entry.

### 1c. Transaction journals (double-entry rows)

`transactions` docs are written at: `wallet/transfer` (4), `services/complete`
(6), `ai/flows/payment-flow.ts` (6), `bus/book-trip` (2), webhooks (2 each),
`parcels/service.ts` (2), `hotels/book` (1), `wallet/credit|debit` (1 each),
`payments/initiate|status` (2 each), `admin/collect-cash` (2),
`withdrawals/service.ts` (1), `transactions/[reference]` (2),
`hotels/bookings/[id]/cancel` (1), `admin-actions.ts` (1).

### 1d. Dead code that must NOT be ported

`src/api/` is **not** under `src/app/`, so Next never routes it. All three files
are dead:
- `src/api/admin/collect-cash/route.ts` (duplicate, smaller)
- `src/api/mesomb/callback/route.ts`
- `src/api/whatsapp/twilio.ts`

Delete these rather than port them. `src/app/api/admin/collect-cash/route.ts`
is the live one.

## 2. Blocker discovered during this audit — read before planning cutover

`service_role` **cannot read most tables**, even with a valid service-role key:

```
GET /rest/v1/profiles  → 403 {"code":"42501",
  "message":"permission denied for table profiles",
  "hint":"... GRANT SELECT ON public.profiles TO service_role;"}
GET /rest/v1/rides     → 403 (same)
GET /rest/v1/wallets   → 200  (14 rows)
```

`wallets` is readable; `profiles`, `rides`, `food_orders`, `parcels`,
`hotel_properties`, `listings`, `kyc_profiles`, `app_settings`,
`role_permissions` and every `*_profiles` table are **not**. A ledger cutover
cannot even read the current state of the tables it must reconcile against.

This is almost certainly caused by the unapplied RLS migration
(`002_rls.sql`), which presumably granted `service_role` while the reverse
files/`supabase db push` conflict prevented it from landing.

**Do not start the cutover until this is fixed and verified.**

## 3. Prerequisites (all must pass before any code changes)

- [ ] Apply `20261002`–`20261009`. Note `20261002_bus_agency_schema` is *also*
      unapplied (`migration list` confirms `remote:""`).
- [ ] Confirm `GRANT SELECT/INSERT/UPDATE ON ALL TABLES IN SCHEMA public TO service_role`
      exists; add it in a new migration if not.
- [ ] Re-run the read test: all 31 inventoried tables return 200.
- [ ] `flag_ledger_mismatches()` returns 0 with the ledger empty.

## 4. Cutover sequence

Each phase is independently reversible. **Never run both stores as writers.**

### Phase A — Ledger populates, Firestore still authoritative (read-only probe)
Ship `lib/ledger/probe.ts`: for every Firestore wallet write, compute the
expected ledger entries and log the delta **without writing**. Run for ≥7 days
of traffic. Exit criterion: zero unexplained deltas.

### Phase B — Freeze window
1. Announce maintenance. Disable money-mutating endpoints via env flag
   (`LEDGER_CUTOVER_FREEZE=1` checked in every writer above).
2. Wait for in-flight webhooks to drain.
3. Snapshot `wallets`, `wallets/*/balances/*`, `transactions`,
   `platform_fees`, `withdrawals`, `transfer_failures`.

### Phase C — Opening-balance backfill
```sql
INSERT INTO ledger_accounts (owner_type, owner_id, currency, balance_minor, opening_minor)
SELECT 'user', u.id, 'XAF', w.balance, w.balance
FROM <firestore_snapshot>.wallets w;  -- via the snapshot, NOT live Firestore
```
Idempotent: `ON CONFLICT (owner_type, owner_id, currency) DO NOTHING`.
`opening_minor` is exactly what the migration already backfills from
`wallets.balance`; do not double-apply.

### Phase D — Switch writers one at a time, lowest-risk first
Each switch is a single PR behind its own flag:
1. `wallet/credit` + `wallet/debit` (admin-only, low volume)
2. `admin/collect-cash`
3. `hotels/book` + cancellation refund
4. `bus/book-trip`
5. `parcels/service`
6. `services/complete` + `services/food/complete` (promo payouts)
7. `rides/complete`
8. `withdrawals` hold/reversal
9. **`wallet/transfer`** last — most complex, highest value at risk

### Phase E — Firestore becomes a read-only mirror
Only after reconcile is zero:
- All 34 writers stop writing Firestore balances.
- `wallets/{uid}.balance` written **only** by an outbox projector consuming
  Postgres `ledger_entries` (append-only source ⇒ reproducible mirror).
- Client reads may keep hitting Firestore during the mirror's life.
- `transactions` mirror likewise.

### Phase F — Remove the dual path
Delete the Firestore balance-write code paths, not just disable them. A dormant
writer is a future double-spend.

## 5. Reconcile to zero

```sql
-- Firestore snapshot vs ledger head, per user
SELECT f.uid, f.balance AS firestore, COALESCE(l.balance_minor,0) AS ledger,
       f.balance - COALESCE(l.balance_minor,0) AS delta
FROM firestore_snapshot_wallets f
LEFT JOIN ledger_accounts l
  ON l.owner_id = f.uid AND l.owner_type='user' AND l.currency='XAF'
WHERE ABS(f.balance - COALESCE(l.balance_minor,0)) > 0;
```
Must return **0 rows** before Phase E. Also verify internal consistency:
`SELECT * FROM flag_ledger_mismatches();` → 0.

## 6. Known problems this plan does NOT solve

- **FX wallets have no ledger home.** §1b must be designed first — per-currency
  accounts or a conversion journal.
- **Promo/influencer splits are 3-4 way.** `services/food/complete` pays vendor,
  agent, creator and admin in one transaction. The ledger needs all four legs to
  balance to the cent.
- **`ai/flows/payment-flow.ts` is AI-orchestrated** — 14 balance mutations
  driven by a model. It must be gated and rewritten deterministically; a
  non-deterministic writer cannot be reconciled.
- **`FieldValue.increment` is server-side atomic.** The Postgres functions must
  be genuinely transactional (they are, per the migration), but any retry
  semantics must be re-proven.