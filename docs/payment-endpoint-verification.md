# Payment Endpoint & Webhook Verification

Status: **partially verified live** — static + live-read checks done on 2026-08-17;
live USSD + webhook mutation tests still require a real handset and production creds.

## 1. Microservice endpoints (`https://eatapay.eatalyft.cm`)

Base URL resolution in `src/lib/mesomb-client.ts`:
`PAYMENT_SERVICE_URL` → `MESOMB_MICROSERVICE_URL` → `https://eatapay.eatalyft.cm`.

| Method | Path | Purpose | Provider | Live result |
|---|---|---|---|---|
| POST | `/api/payments/collect` | Charge (push USSD prompt) | MTN / ORANGE | not called (mutating) |
| POST | `/api/payments/deposit` | Payout | MTN / ORANGE | not called (mutating) |
| POST | `/api/payments/refund` | Refund a collection | MTN / ORANGE | not called (mutating) |
| GET | `/api/payments/status` | App/system status + balances | both | **200** — `{success:true, balances:[ORANGE, MTN], countries:[CM]}` |
| GET | `/api/payments/transactions` | Transaction log | both | **400** — exists, requires service auth |
| GET | `/api/payments/transactions/check?reference=` | Single tx status | both | not called |
| POST | `/webhooks/mesomb` | Receives MeSomb status events | both | not called (mutating) |

## 2. Main-app endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/payments/initiate` | Create manifest + dispatch via `collectPayment` (see `src/app/api/payments/initiate/route.ts`) |
| POST | `/api/payments` | Direct initiate bridge (`initiateRailwayPayment`) |
| GET | `/api/payments/status` | Poll status via `checkTransaction` |
| POST | `/api/webhook/mesomb` | Main app's authoritative MeSomb webhook handler |
| POST | `/api/wallet/{credit,debit,lookup,transfer}` | Wallet operations |
| POST | `/api/v1/wallet/pay` | Wallet pay |

## 3. Webhook topology — TWO handlers, ONE wired (audit finding)

1. **Microservice** `POST /webhooks/mesomb` (`mesomb-microservice/src/routes/webhooks.js`)
   — updates `transactions/{reference}` status and **credits wallet balance directly**
   on TOPUP success (`FieldValue.increment(amount)`). No signature check, no
   idempotency guard, no notifications, no mission activation.
2. **Main app** `POST /api/webhook/mesomb` (`src/app/api/webhook/mesomb/route.ts`)
   — documented as the "single source of truth": atomic `runTransaction` status
   update, `payments/{reference}` write, wallet credit, mission activation, FCM +
   WhatsApp notifications, idempotency guard (duplicate + no-success-regression).

**Concern:** the admin panel instructs configuring MeSomb's webhook to the
microservice URL (`eatapay.eatalyft.cm/webhooks/mesomb`), and nothing calls the
main app's `/api/webhook/mesomb` — so mission activation + notifications never
fire, and if both handlers were ever wired, TOPUP wallets would be **credited
twice**. This needs an explicit decision: either forward microservice webhooks to
the main app (single source of truth) or move the credit/notify logic into the
microservice handler. Not changed here — flagged for the owner.

## 4. Verified live (this session)

- `https://eatapay.eatalyft.cm` resolves (Cloudflare) and `GET /api/payments/status`
  returns 200 with both provider balances (MTN + ORANGE, XAF, CM).
- `https://mesomb.eatalyft.cm` resolves to **no IPs** (dangling DNS) — the old
  hardcoded URL was unreachable; every dispatch would fail NETWORK_ERROR.
- Code default + comments + admin UI + health-check URL corrected to
  `eatapay.eatalyft.cm`; `.env.example` now documents the MESOMB section.

## 5. Blocked here (needs your environment)

- `npm run typecheck` / `npm run lint`: require `node_modules`; `npm install`
  crawls at ~28 KB/s on this connection (a single sharp binary took 27 min) —
  run on a normal network: `npm install` (no lockfile exists yet) then
  `npm run typecheck` and `npm run lint`.
- Live settle repro (insufficient-balance MTN account): needs Firebase creds
  (`.env.local` present) + the app running + a real handset. `PAYMENT_SIMULATION=true`
  exercises dispatch offline but the webhook (final status) never fires.

## 6. Manual test checklist (MTN + ORANGE)

1. `GET https://eatapay.eatalyft.cm/api/payments/status` → 200, both balances present.
2. Initiate a settle payment with an **insufficient-balance** MTN number:
   confirm the UI shows the INSUFFICIENT_FUNDS message (not "cancelled"/generic).
3. Repeat with ORANGE.
4. Valid MTN number, confirm USSD → webhook → transaction `success`; wallet credited
   exactly once (watch for double-credit if both webhook handlers run).
5. Check `transactions/{trxID}` status transitions: pending → processing → success.
6. Verify notifications (FCM/WhatsApp) fire — only if the main app handler runs.
7. Duplicate-webhook test: POST the same event twice → status unchanged, wallet
   credited once (main app guard) / twice (microservice handler — currently unguarded).
