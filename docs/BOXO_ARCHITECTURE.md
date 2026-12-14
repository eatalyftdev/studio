# Boxo Super-App Integration

EataLyft is the **host app**. Boxo miniapps are launched inside the EataLyft customer app for eSIM, games, gift cards, bill payments, hotels and other approved services.

The implementation lives under `src/lib/boxo/` and `src/app/api/boxo/`. Boxo order, payment, pricing and consent records are authoritative in MariaDB. Firebase Authentication identifies the EataLyft user; MariaDB resolves the application profile and wallet.

## Direction of calls

| Flow | Caller → Callee | EataLyft endpoint / Boxo endpoint |
| --- | --- | --- |
| Create order payment | Boxo platform → EataLyft | `POST /api/boxo/order-payments` |
| Get payment status | Boxo platform → EataLyft | `POST /api/boxo/order-payments/status` |
| Confirm payment | EataLyft customer app → EataLyft | `POST /api/boxo/order-payments/{id}/confirm` |
| Read customer quote | EataLyft customer app → EataLyft | `GET /api/boxo/order-payments/{id}/quote` |
| Settlement callback | EataLyft → Boxo | `POST {BOXO_PLATFORM_URL}/api/v1/orders/complete-order/` |
| Direct identity handoff | EataLyft → Boxo | `POST {BOXO_PLATFORM_URL}/api/v1/connect/` |
| Revoke user consent | EataLyft → Boxo | `POST {BOXO_PLATFORM_URL}/api/v1/accounts/consent/revoke/` |

The Boxo platform calls EataLyft for order creation and status. Only `complete-order`, `connect`, and consent operations are outbound calls from EataLyft.

## Domain and Boxo dashboard callback configuration

Use separate callback registrations for staging and production. Do not point the staging Boxo app at production.

| Boxo setting | Staging URL | Production URL |
| --- | --- | --- |
| Create Order Payment | `https://staging.eatalyft.cm/api/boxo/order-payments` | `https://eatalyft.cm/api/boxo/order-payments` |
| Get Payment Status | `https://staging.eatalyft.cm/api/boxo/order-payments/status` | `https://eatalyft.cm/api/boxo/order-payments/status` |

The Direct Connect route `/api/boxo/connect` is called by the EataLyft mobile app; it is not a Boxo-to-host callback URL. EataLyft calls Boxo's `/api/v1/connect/` endpoint from the server.

Before enabling a Boxo miniapp:

- Enable Direct Connect for the EataLyft host app.
- Configure the staging and production outbound server IPs for Boxo partnership allowlisting, or configure the request-signing scheme supported by Boxo.
- Keep Boxo's payment callback authentication on host-app credentials. Do not enable the "Use access token" mode until EataLyft implements and verifies the corresponding token-validation contract.
- Register exact Showroom app IDs in `BOXO_MINIAPP_APP_IDS` on the server and the matching public IDs in the Expo app configuration.
- Verify XAF support, required profile fields, sandbox payment behavior, refunds and the partner settlement model before enabling the miniapp.


## Order and amount validation

Boxo's authenticated create-order-payment request contains the miniapp order ID, user reference, amount, currency and order details.

1. Verify the Boxo host-app credentials.
2. Require a registered Showroom `app_id`; an empty registry fails closed.
3. Resolve the customer against an active MariaDB user.
4. Accept XAF only and whole XAF amounts within the configured server-side limit.
5. If an EataLyft order intent already exists for that user and miniapp order ID, its amount, currency and service kind are authoritative.
6. Otherwise create an immutable host-side intent from the authenticated and validated Boxo order request. This is necessary for the documented Boxo flow, where the miniapp creates its order and Boxo calls the host app directly.
7. Calculate the customer-facing quote on the server and persist the original Boxo order separately from the EataLyft pricing snapshot.

A request cannot select another user's wallet: the body user reference must agree with the authenticated `X-User-ID` header when that header is supplied, the user must exist in MariaDB, and the later confirmation endpoint verifies the signed-in EataLyft user owns the payment.

## Pricing policy

All pricing policy values are whole XAF and are stored in MariaDB in `service_pricing_policies`.

- Boxo service markup: default 2%.
- EataLyft platform fee: default 2%.
- Combined Boxo fees must remain between 3% and 5%.
- The original Boxo order amount is preserved.
- The customer quote displays the original amount, service markup, platform fee and final total.
- The fee snapshot is immutable on the payment record and is not written into Boxo's `custom_attributes`.

Admins need the `fees.read` permission to view pricing and `fees.manage` to change the policy. Super-admin permissions are seeded separately from the initial role schema.

## MariaDB persistence

| Table | Purpose |
| --- | --- |
| `boxo_order_intents` | Immutable owner, amount, currency and order kind; status `pending → consumed` |
| `boxo_order_payments` | Boxo order/payment lifecycle, original order, pricing snapshot and custom attributes |
| `boxo_consents` | Local consent audit by user and registered miniapp |
| `boxo_webhook_events` | Idempotency/inbox records for Boxo events |
| `service_pricing_policies` | Versioned server-side pricing configuration |

All monetary amounts are stored in integer minor units: **100 minor units = 1 XAF**. Application-facing Boxo payloads use whole XAF and are converted at the persistence boundary.

The migration is `database/migrations/004_boxo_pricing_mariadb.sql`. It must be applied after migrations 001–003. Do not create or modify these tables manually on the VPS.

## Settlement

The customer confirmation endpoint is authenticated with the EataLyft session/Firebase identity. It verifies ownership, then the wallet settlement posts a balanced, idempotent transaction through the MariaDB ledger:

- Debit: customer's XAF wallet.
- Credit: Boxo provider-clearing payable for the original order amount.
- Credit: EataLyft service-markup revenue.
- Credit: EataLyft platform-fee revenue.

The total customer debit must equal the sum of all credits. Insufficient funds fail the payment. No Firestore wallet, user balance or financial-ledger write is allowed.

The settlement idempotency key is derived from the Boxo order payment ID. A retry cannot debit the wallet twice. The outbound `complete-order` callback is best-effort after local settlement; Boxo can poll the host status endpoint if the callback is unavailable.

The Boxo wholesale amount, when supplied, is retained as reconciliation evidence. It is not treated as a prepaid partner balance deduction unless Boxo confirms that the EataLyft partnership is on the prepaid model.

## Direct Connect and consent

The customer app invokes the Boxo SDK's Direct Connect lifecycle hook. After the user accepts Boxo's consent screen:

1. The mobile app sends its Firebase ID token to `POST /api/boxo/connect`.
2. The server verifies the session and reads the active user from MariaDB.
3. Only verified email/phone and the minimum required name fields are sent.
4. The server calls Boxo `POST /api/v1/connect/` with `client_id`, `app_id` and `user_data`.
5. The returned `token` and `refresh_token` are passed to the SDK; Firebase credentials are never forwarded to the miniapp.
6. A local consent audit is written to MariaDB.

Direct Connect authentication is managed by the Boxo partnership configuration (for example outbound IP allowlisting or request signing). It does not use the inbound host-app Basic-auth header by default. The host's inbound Boxo payment endpoints use the configured host-app credential scheme.

`POST /api/boxo/consent/revoke` calls Boxo's revoke-consent endpoint and marks the local MariaDB consent audit as revoked. `Boxo.logout()` clears the miniapp webview/session on host-app logout; it is not the same as revoking consent.

## Configuration

Server scope only (never `NEXT_PUBLIC_*`):

- `BOXO_PLATFORM_URL`
- `BOXO_CLIENT_ID`
- `BOXO_CLIENT_SECRET`
- `BOXO_WEBHOOK_SECRET` (only if the configured webhook signature mode requires it)
- `BOXO_EVENT_BRIDGE_URL` (only when the event bridge is enabled)
- `BOXO_MINIAPP_APP_IDS` — JSON map of category names to verified Boxo Showroom app IDs

Mobile build-time values:

- `EXPO_PUBLIC_BOXO_CLIENT_ID`
- `EXPO_PUBLIC_BOXO_MINIAPP_ID`
- `EXPO_PUBLIC_API_BASE_URL`

Never put the Boxo client secret in an Expo or `NEXT_PUBLIC_*` variable. Do not invent app IDs or enable a category until the Showroom record and required user fields are verified.

## Verification

Unit coverage is in `tests/boxo-payments.test.ts`, `tests/service-pricing.test.ts` and the relevant Boxo adapter tests. The live integration still requires Boxo to enable Direct Connect and Payments for the EataLyft host app, register the exact HTTPS callback URLs, configure outbound IP allowlisting/request signing, and provide sandbox miniapp IDs.

## Separate EataLyft-owned service orders

The legacy EataLyft service-order workflow under `src/lib/boxo/service-order.*` is separate from Boxo's host-app payment callbacks. Its internal payment initiation remains disabled for the agreed initial rollout and must not be enabled until that workflow is independently migrated to MariaDB and tested. The Boxo miniapp order/payment lifecycle documented above does not depend on that legacy store.
