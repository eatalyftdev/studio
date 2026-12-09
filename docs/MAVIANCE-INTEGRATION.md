# Maviance Smobilpay Integration

**Status:** OAuth2 client, dynamic catalogue/discovery endpoints and a signed MariaDB callback inbox are implemented on the feature branch. Quote/collect order orchestration, transaction matching, ledger posting and end-to-end fulfilment remain pending. No live credentials are committed.

## 1. API version and authentication

Use the current S3P v3.2 API contract. The current documentation specifies OAuth 2.0 `client_credentials`:

1. POST to `{MAVIANCE_API_BASE_URL}/oauth/token` using HTTP Basic credentials `publicKey:secretKey`.
2. Cache the returned bearer token using its actual `expires_in` value.
3. Refresh approximately 60 seconds before expiry.
4. Send `Authorization: Bearer …` to `/v2/*` endpoints.

Do not mix the current OAuth2 contract with the older S3P HMAC/OAuth1-style authorization documented by the legacy API pages.

## 2. Implemented server client

`src/lib/maviance/client.ts` provides:

- OAuth2 token acquisition and in-process token caching.
- Dynamic merchant and service discovery.
- Cashout/cashin package discovery.
- Bill, airtime/data top-up, voucher, product and subscription discovery.
- Service-number verification.
- Quote, collect and transaction-status methods.
- Raw-body HMAC-SHA1 callback signature verification.
- Signed callback inbox at `POST /api/webhooks/maviance`, durably deduplicated in MariaDB by `X-Delivery`. Callbacks are stored as `unmatched`; they do not mark payments paid or trigger fulfilment.
- Normalization of `PENDING`, `SUCCESS`, `ERRORED` and `REVERSED` states.

Authenticated discovery endpoints:

- `GET /api/maviance/catalog` — merchants, or services when `merchant` is supplied.
- `GET /api/maviance/discover?type=topup|voucher|product|bill|subscription|verify` — dynamic product/bill lookup.

All signed-in users can access discovery; no admin/provider-role restriction is applied. The returned catalogue is account-specific. Do not hardcode MTN, Orange, Camtel, DStv or other providers as available until the live account catalogue confirms them.

## 3. Required transaction lifecycle before enabling payments

Every transaction must:

1. Create an immutable EataLyft order/payment intent with a unique environment-prefixed `trid`.
2. Re-check service and `payItemId` validity. Bill lookup IDs are short-lived; do not cache them for long.
3. Request a quote using `payItemId` and the exact provider amount.
4. Store the quote snapshot and expiry.
5. Execute `collectstd` immediately with `quoteId`, `serviceNumber`, `customerPhonenumber` where required, and `trid`.
6. Persist the returned PTN immediately, with status `PENDING`.
7. Accept only callbacks with a valid HMAC over the exact raw request body.
8. Use `verifytx` as a fallback, no more frequently than once every 10 seconds per transaction.
9. Fulfil only on verified `SUCCESS`. `PENDING` is not success; `ERRORED` and `REVERSED` must not fulfil.
10. Write the payment, provider cost, EataLyft fees, user transaction and accounting journal atomically/idempotently.

The client methods for quote, collect and verify, and the signed MariaDB callback inbox are present. Public collect endpoints, transaction matching, ledger posting and callback-driven fulfilment are deliberately not enabled until the complete order/ledger lifecycle is implemented and tested.

## 4. Pricing constraint requiring Maviance confirmation

The Maviance API distinguishes generic collections via `/cashout` from value-added services such as bills, top-ups, vouchers and subscriptions. VAS uses its own `payItemId` and quote/execute flow.

EataLyft must not simply add its Platform Fee to a bill amount or top-up denomination if that changes the amount delivered to the utility/mobile provider. The current documentation describes an exact transaction amount for the quote, but does not establish a universal extra-fee/markup field for every VAS product.

Before enabling Maviance fees, confirm one supported commercial/payment pattern with Maviance:

- provider-side surcharge/partner fee support that preserves the exact bill/top-up value; or
- collect the full customer total through an EataLyft collection first, then execute the VAS transaction from the partner account balance; or
- a separate, clearly disclosed EataLyft fee collection alongside the exact provider payment.

Do not enable a two-prompt flow without an explicit product decision and customer disclosure. The customer must see the full total before confirming.

## 5. Environments and credentials

Server-only variables:

- `MAVIANCE_API_BASE_URL`
- `MAVIANCE_PUBLIC_KEY`
- `MAVIANCE_SECRET_KEY`
- `MAVIANCE_WEBHOOK_SECRET`
- `MAVIANCE_ENVIRONMENT`
- `MAVIANCE_CALLBACK_URL`

Maviance supplies a separate staging base URL and staging credentials during onboarding. Use those for `staging.eatalyft.cm`. Never expose keys via `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*`, commit them, or log them.

## 6. Acceptance tests

- Token mint, reuse and early refresh.
- Dynamic merchant/service catalogue.
- Cameroon airtime/data and each bill provider actually enabled in the account.
- Bill lookup, stale `payItemId`, verification and quote expiry.
- Quote/collect idempotency and PTN persistence.
- Callback HMAC, duplicate callback, reversed transaction and delayed callback.
- `verifytx` fallback at the provider's rate limit.
- No fulfilment before verified success.
- Refund/reversal handling and ledger reconciliation.
- Customer-facing total, exact provider amount and fee split reconcile to the XAF.
