# Boxo Orders, Host-App Payments and Monthly Invoice Reconciliation

**Status:** Owner-approved requirements captured; implementation pending end-to-end audit  
**Reference docs:** Boxo Payments, Boxo Connect, Standard Events, Refunds and eSIM Integration  
**Commercial model:** Boxo invoices EataLyft monthly for fulfilled/chargeable orders; EataLyft reconciles and pays the invoice under the partner agreement. Do not assume Boxo's optional prepaid-balance model is enabled.

## 1. Integration boundary

EataLyft is the host app and payment orchestrator. Boxo miniapps initiate order payment requests through the Boxo Platform. EataLyft must:
- Authenticate Boxo's requests using the configured host-app credentials or approved access-token mode.
- Validate the miniapp/app/client identifiers, user reference, currency, amount and order details.
- Create an immutable local Boxo order record and a payment intent in the central EataLyft Payment Service.
- Return a stable `order_payment_id` to Boxo.
- Process the user's payment using the configured EataLyft payment method, initially Maviance or the user's EataLyft wallet, subject to approved payment policy.
- Notify Boxo of payment outcomes through its configured completion callback and support status polling.
- Reconcile fulfilment events and monthly invoices without treating an order as fully delivered merely because the payment succeeded.

Boxo's documented payment flow includes a create-order-payment endpoint, a get-payment-status endpoint and a Boxo-to-miniapp completion callback. The status values documented for that API are `in_process`, `paid`, `cancelled` and `failed`. All endpoints must use HTTPS and the configured authentication scheme.

## 2. Required identifiers and records

Persist, at minimum:
- EataLyft internal order ID.
- Boxo `app_id`, `client_id`, `miniapp_order_id`, `hostapp_user_id`.
- EataLyft `order_payment_id` returned to Boxo.
- EataLyft payment-intent and ledger transaction IDs.
- Currency and decimal-safe amount fields, subtotal, shipping, discount, tax and total where supplied.
- Item/product/plan details and `custom_attributes`, including provider net price where supplied.
- Payment status, fulfilment status and the full event history.
- Created, paid, fulfilled, failed, cancelled, expired and reconciled timestamps.
- Refund request IDs, amounts, currency, status and provider references.
- Invoice period, invoice number, invoice line references, reconciled amount, discrepancy and settlement status.

Use decimal-safe monetary representation; never use floating-point arithmetic for ledger amounts. Preserve source currency and amount snapshots. For local-price eSIM orders, respect the amount snapshot supplied by Boxo; do not re-convert the price after the order was created.

## 3. Payment lifecycle

### Create order payment
- Validate request authentication and required fields.
- Enforce idempotency on the Boxo order identity so duplicate create requests do not create duplicate charges.
- Persist order and payment intent before responding.
- Return HTTP 200 with `order_payment_id` for accepted requests, or the documented `error_code` format for rejected requests.
- Do not report `paid` until the EataLyft payment service confirms settlement.

### Status query
- Return the authoritative EataLyft status mapped to Boxo's documented values.
- If payment is still pending, return `in_process`.
- Do not trust a client-side SDK success event as the only proof of payment; confirm against the server-side payment record/provider callback or internal wallet ledger.

### Completion callback
- Send the configured Boxo completion callback after authoritative status changes.
- Authenticate incoming Boxo callbacks using the agreed IP allowlist or request-signaturing method; do not rely on an unauthenticated public webhook.
- Make callbacks idempotent and tolerate retries/out-of-order delivery.
- Persist the outbound request, response, attempt count, last error and next retry time.
- Support Boxo status polling as a recovery mechanism if the callback fails.

## 4. eSIM fulfilment, failure and expiry

Implement the documented eSIM webhook event types:
- `order.completed`: fulfilment succeeded; record eSIM/order identifiers and delivery data.
- `order.failed`: fulfilment failed; assess refund eligibility and initiate the approved refund workflow.
- `order.expired`: the pending order was not finalized within Boxo's documented 15-minute window; mark it expired/cancelled as appropriate and prevent late fulfilment or double charging.
- `sim.activated`, `sim.expired`, `sim.data_zero` and `sim.data_low`: update the customer's eSIM lifecycle and notify the user where appropriate.

Boxo's eSIM documentation states that pending orders are automatically cancelled after 15 minutes if no final paid/failed status is received from the host app. EataLyft must therefore:
- Start an expiry deadline at order creation, aligned to Boxo's documented 15 minutes.
- Ensure our status callback is delivered promptly.
- Use a durable scheduled job/queue to reconcile orders approaching expiry and stale pending orders.
- Treat Boxo's `order.expired` event as an authoritative lifecycle event after authentication and correlation.
- Handle race conditions where payment confirmation and expiry arrive near-simultaneously; the first valid terminal transition wins under a locked/idempotent state machine.
- Never mark an expired order paid solely because of a late client response. Reconcile with payment provider and Boxo before any refund or fulfilment action.

## 5. Monthly invoicing and reconciliation (owner's commercial arrangement)

The owner's current agreement is monthly invoicing by Boxo, rather than maintaining a prepaid wholesale balance.

Build an EataLyft Boxo Partner Ledger/statement that captures each chargeable order and the agreed wholesale/provider amount. For every monthly period:
1. Generate an order statement with Boxo order ID, EataLyft payment reference, miniapp, user reference, currency, gross customer amount, provider/wholesale amount, tax/discount where relevant, fulfilment status, refund/adjustment and invoice eligibility.
2. Import or enter Boxo's monthly invoice and its line items.
3. Match invoice lines to EataLyft order records using stable Boxo order IDs/references.
4. Identify missing, duplicated, unfulfilled, expired, refunded, mismatched-currency and amount-discrepancy lines.
5. Produce a reconciliation report with matched total, unmatched orders, disputed lines, credits/refunds and net payable.
6. Require authorized finance/admin approval before recording invoice settlement.
7. Record settlement date, amount, currency, payment reference and supporting invoice/document.
8. Keep all source records and reconciliation snapshots for audit.

Do not automatically pay Boxo simply because an invoice arrives. Do not treat customer collections as Boxo wholesale cost. Keep customer revenue, EataLyft margin/fees, Boxo wholesale liability, provider fees, refunds and invoice settlement as separate ledger dimensions.

The Boxo documentation also describes an optional pre-paid partner balance using `wholesale_total`, including a staging exclusion. That is a separate commercial mode. Do not implement or send `wholesale_total` unless Boxo confirms that EataLyft is actually enrolled in that pre-paid model. The current monthly-invoice agreement takes precedence for this implementation.

## 6. Refunds

Implement Boxo's standard `refund_request` and `refund_status` events:
- Deduplicate every refund by the sender-generated `refund_id`.
- Support partial and multiple refunds, but total refunds must never exceed the original amount charged.
- Acknowledge an inbound refund request with HTTP 200 and an empty JSON object immediately, then process asynchronously.
- Return exactly one terminal state for each request: `completed`, `failed` or `cancelled`; terminal states never change.
- Persist the amount and currency exactly as requested and tie it to the original `order_payment_id`.
- Reconcile refunds against the payment ledger and Boxo monthly invoice/credit note.
- Alert finance/support when no final result arrives within the documented monitoring window (Boxo gives seven days as an example).

## 7. Boxo Connect and user identity

- Use EataLyft's stable internal user reference as the Boxo host-app user reference.
- Provide only verified user details required by the miniapp: verified email and/or E.164 phone, first and last name.
- Use the configured Boxo Connect OAuth or Direct flow; do not invent endpoints or skip user consent.
- Store access tokens securely and validate token lifetime/refresh behavior.
- Handle consent retrieval and revocation. When a user revokes consent or deletes their EataLyft account, follow Boxo's revoke-consent flow and remove the miniapp-side user data where required.
- Clear Boxo miniapp WebView/session state on host-app logout as specified by the SDK.

## 8. Security, durability and operations

- Keep Boxo client ID/secret and signing keys in environment-specific secret storage; never commit them.
- Validate authentication, request signatures/IP allowlists and payload schemas.
- Verify webhook signatures/authentication before processing.
- Store inbound events in a durable inbox with unique external event IDs and idempotent handlers.
- Use a transactional outbox for outbound callbacks and refund-status events.
- Retry transient failures with bounded exponential backoff; move exhausted deliveries to a dead-letter queue and expose manual replay.
- Preserve raw event payloads with appropriate PII protection and retention controls.
- Add admin views for Boxo orders, payment status, fulfilment status, expired orders, callback delivery, refunds, monthly statements, invoice matching and settlement approval.
- Provide metrics/alerts for pending orders nearing 15 minutes, callback failures, repeated webhook events, unfulfilled paid orders and invoice discrepancies.

## 9. Staging acceptance tests

- Duplicate create-order-payment request returns the same payment reference and does not double-charge.
- Wallet and external-provider payments map to the correct Boxo status.
- Status polling returns current authoritative state.
- Callback success, timeout, retry and duplicate delivery are handled.
- An unauthenticated or incorrectly signed callback is rejected.
- eSIM completed, failed, expired and activation/data lifecycle events update the right customer/order.
- A pending order expires at 15 minutes and late callbacks do not create duplicate charges or fulfilment.
- Refund request deduplication, partial refunds, cumulative refund ceiling and final-state immutability work.
- Monthly statement matches invoice lines; missing, duplicated and mismatched lines are flagged.
- Finance approval and invoice settlement are audited.
- Staging events never create a production Boxo liability or payment.

## 10. Official Boxo references

- Host-app Boxo Payments: https://boxo.mintlify.app/host-apps/BoxoPayments
- Host-app Boxo Connect: https://boxo.mintlify.app/host-apps/BoxoConnect
- Standard Events: https://boxo.mintlify.app/events/introduction
- Refunds: https://boxo.mintlify.app/events/refunds
- eSIM Integration: https://boxo.mintlify.app/mini-apps/esim/integration

These references were reviewed on 2026-12-08. Confirm partner-dashboard configuration and the signed commercial agreement with Boxo before enabling live callbacks or invoice settlement.
