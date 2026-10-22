# Boxo Super-App Integration

EataLyft is the **host app**; the miniapp (`app_iUygGr`) runs inside it and offers
eSIM, Games, Gift Cards, Bill Payments and Hotels. This document records the
corrected end-to-end flow implemented under `src/lib/boxo/` and
`src/app/api/integrations/boxo/`.

## Direction of calls

| Flow | Caller → Callee | Endpoint |
| --- | --- | --- |
| Payment start | Boxo platform → EataLyft | `POST /api/integrations/boxo/order-payments` |
| Payment status | Boxo platform → EataLyft | `GET\|POST /api/integrations/boxo/order-payments/status` |
| Settlement callback | EataLyft → Boxo | `POST {BOXO_PLATFORM_URL}/api/v1/orders/complete-order/` |
| Identity handoff | EataLyft → Boxo | `POST {BOXO_PLATFORM_URL}/api/v1/connect/` |

The earlier `boxo.client.ts` modelled `create-order-payment` /
`get-payment-status` as **outbound** platform calls. That was inverted and is
fixed: those two are host endpoints Boxo calls, and only `complete-order` /
`connect` are outbound.

## Trusted-amount rule

Boxo is treated as an untrusted caller for money. Before checkout the miniapp
registers an order intent:

```
POST /api/integrations/boxo/order-intents   (EataLyft user auth)
  { kind, amount, currency, miniappOrderId, metadata? }
```

persisted to `boxo_order_intents/{sha256("intent" + miniappOrderId)}`. When Boxo
later calls create-order-payment, the host re-derives amount/currency from that
intent and rejects the request (`ORDER_NOT_FOUND`, `AMOUNT_MISMATCH`,
`USER_MISMATCH`) if anything differs. A missing intent is never auto-created, so
the platform can never make the host debit an arbitrary amount.

## Persistence

| Collection | Doc id | Purpose |
| --- | --- | --- |
| `boxo_order_intents` | `boxo_<sha256("intent"+miniappOrderId)>` | trusted amount/currency per order, `pending → consumed` |
| `boxo_order_payments` | `boxo_<sha256(clientId+appId+miniappOrderId)>` | payment lifecycle `in_process → paid\|failed\|cancelled` |

Deterministic ids make create-order-payment idempotent for a given order. Doc ids
never contain raw user input, so a hostile `miniapp_order_id` cannot escape the
collection.

## Settlement

`POST /api/integrations/boxo/order-payments/{id}/confirm` is authenticated as the
**EataLyft user** (Firebase ID token) and is the only step that moves money. The
default `WalletSettlement` debits `wallets/{uid}` and writes a `transactions`
row atomically; insufficient funds fail the payment. Unknown service kinds,
non-XAF currencies and non-integer amounts fail closed with
`SERVICE_SETTLEMENT_UNAVAILABLE` / `CURRENCY_UNSUPPORTED` / `INVALID_AMOUNT`
rather than charging a user for something the adapter cannot fulfil.

Confirmation is idempotent: a payment that is not `in_process` is returned as-is
and never debited twice. The outbound `complete-order` callback is best-effort —
a platform outage does not fail an already-settled payment, because Boxo can poll
status.

## Authentication

- **Inbound (Boxo → host):** `Authorization: Basic|Token base64(client_id:secret_key)`,
  compared in constant time; optional `X-User-ID`. Missing config → `503`, bad
  credentials → `401`. Secrets are never logged.
- **Outbound (host → Boxo):** `Authorization: Basic base64(client_id:secret_key)`.
- **Host user routes:** Firebase ID token via `verifyToken`, plus per-IP rate limits.

## Errors

Order-level problems are returned in a **200** body as `{ error_code }` per Boxo
docs; only auth/config failures use non-200. Codes in use: `ORDER_NOT_FOUND`,
`INVALID_ORDER_DATA`, `AMOUNT_MISMATCH`, `USER_MISMATCH`, `INVALID_APP`,
`ORDER_ALREADY_EXISTS`, `BOXO_NOT_CONFIGURED`.

## Configuration

Server scope only (never `NEXT_PUBLIC_*`), see `.env.example`:
`BOXO_PLATFORM_URL`, `BOXO_CLIENT_ID`, `BOXO_CLIENT_SECRET`,
`BOXO_WEBHOOK_SECRET`, `BOXO_EVENT_BRIDGE_URL`, `BOXO_MINIAPP_APP_IDS`.

## Tests

`tests/boxo-payments.test.ts` covers auth parsing/verification, trusted-amount
enforcement, idempotent create/confirm, ownership checks, settlement guards and
the outbound complete-order request, using an in-memory store and fake
settlement (no Firestore, no live Boxo).
