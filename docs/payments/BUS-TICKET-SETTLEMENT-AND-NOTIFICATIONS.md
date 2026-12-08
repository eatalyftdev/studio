# Bus Ticket Settlement, Commission and Delivery Requirements

**Status:** Owner requirements captured; implementation pending source-code and ledger audit  
**Scope:** Bus tickets, agencies, passenger bookings, wallet/provider payments, admin settlement, SMS and WhatsApp delivery

## 1. Parties and booking model

The booking/payment model must distinguish:
- **Payer / purchaser:** the authenticated user who funds the booking.
- **Passenger / beneficiary:** the person whose name and travel details appear on the ticket.
- **Agency:** the transport operator entitled to the ticket fare, subject to any approved commission.
- **EataLyft platform/admin:** recipient of the separately configured ticket/service fee and any separately approved commission allocation.
- **Other service beneficiaries:** handymen, nannies and other marketplace providers must use the same central ledger/payment infrastructure but their own service-specific settlement policies.

A user must be able to book:
1. A ticket for themselves; or
2. A ticket for another passenger.

Purchaser identity and passenger identity/contact details must be stored separately. The booking flow must clearly capture the passenger's name and required travel details, plus the number/email/WhatsApp destination used for ticket delivery. Do not assume the purchaser is the passenger.

## 2. Bus ticket money flow — required audit

The owner describes the intended ticket payment as having distinct monetary components:

1. **Agency ticket fare:** the fare amount owed to the transport agency.
2. **Ticket/service fee:** an additional fee shown at checkout and credited to the EataLyft admin/platform wallet.
3. **Commission:** an additional commission allocation that must be identified and verified separately. Its calculation basis, payer, recipient and relationship to the ticket fee are not yet confirmed.

The current implementation must be audited to establish whether these components already exist, whether the admin wallet exists, and whether the amounts are posted correctly. Do not infer implementation from UI labels or a pricing constant.

### Required invariants

- The agency fare must be credited to the correct agency's ledger account/wallet, not silently mixed with EataLyft revenue.
- The ticket/service fee must be credited to a distinct EataLyft admin/platform ledger account.
- Any commission must be represented as a separate, traceable allocation with an explicit policy and beneficiary.
- A single successful payment must create one balanced, idempotent set of ledger postings.
- Wallet-funded bookings must debit/reserve the purchaser's wallet and allocate the agency/platform amounts atomically.
- External-provider-funded bookings must not credit agency/admin wallets until the payment is authoritatively confirmed.
- Failed, pending, expired, reversed and refunded payments must not leave spendable agency/admin balances.
- Duplicate callbacks, retries or concurrent booking requests must not create duplicate tickets, fees, commissions or wallet credits.
- Wallet balances are derived from the authoritative ledger; a cached balance is not a second source of truth.
- Record gross paid, agency fare, ticket fee, commission, provider fee, refunds/reversals and net settlement separately. Snapshot the applied fee/commission policy on each transaction so later admin changes do not rewrite history.

### Commission questions that must be resolved before coding

The owner has confirmed that commission also exists, but the following are not yet established:
- Is commission deducted from the agency fare, added on top of the checkout total, or calculated from the ticket fee?
- Who pays it: passenger, agency or EataLyft?
- Who receives it: EataLyft, an agency/referral party or another beneficiary?
- Is the commission fixed per ticket, percentage-based, agency-configurable or admin-configurable?
- Is the commission distinct from the ticket/service fee, or is one a component of the other?

Do not double-charge the passenger or double-credit EataLyft by treating the ticket fee and commission as the same revenue without an explicit policy.

## 3. Central payment service

All ticket payments must go through the central EataLyft Payment Service:
- Bus booking code requests a payment using a stable service-specific reference and amount breakdown.
- The payment service handles provider selection, idempotency, payment states, callback verification, reconciliation and refunds.
- Maviance Smobilpay is the only active provider in the approved initial target.
- Wallet payment is an internal ledger transfer, not an external provider call.
- Payment provider fees and EataLyft ticket fees/commissions are separate accounting dimensions.
- Service modules must not directly call provider SDKs or write their own wallet/ledger entries.

## 4. Ticket issuance and public access

- A ticket is issued only after the booking is confirmed as paid (or otherwise explicitly authorized by the business policy).
- Each ticket has a stable internal ID, human-readable reference, QR/validation token, journey/agency details and passenger details.
- A public ticket link must use an unguessable, revocable or expiring opaque token; never expose sequential database IDs or unrestricted passenger records.
- The public page must expose only the minimum information needed to view/validate the ticket. Sensitive passenger data must be minimized and protected.
- The QR code and public link must resolve to the same canonical ticket record and reflect cancellation/refund/validation status.
- Ticket validation by the agency/station must be authenticated and auditable; public viewing must not imply permission to mark a ticket as boarded or consumed.

## 5. SMS and WhatsApp ticket notifications

Create a centralized notification service, analogous in structure to the payment service, with channel adapters and durable delivery records.

### Trigger

- Send ticket notifications only after payment confirmation and successful ticket issuance.
- Trigger from a durable outbox/event so provider or messaging outages do not roll back a paid booking.
- Use an idempotency key per ticket, recipient and notification type to prevent duplicate sends.
- Retry transient failures with bounded backoff; retain delivery status, provider message ID, attempt count and failure reason.

### SMS

- Send a concise confirmation SMS to the verified/available phone number selected for the booking.
- Include ticket reference, route/journey summary and a short ticket link where supported.
- Respect phone-number country code normalization and user notification preferences.
- Audit the current SMS provider and existing OTP/WhatsApp configuration before choosing or adding an SMS provider. Do not assume an OTP provider is suitable for transactional ticket SMS.

### WhatsApp

- Send a WhatsApp ticket notification containing a branded ticket presentation (approved image or PDF/document template as supported by the provider), ticket summary and secure ticket link.
- Use approved WhatsApp Business templates where the provider/Meta policy requires them; OTP templates are not automatically valid for ticket delivery.
- Confirm the correct recipient: passenger, purchaser, or both according to the user's choice and consent.
- Keep the public link secure and avoid placing unnecessary personal data in the message body or preview.
- Existing WhatsApp Cloud API credentials may be present for OTP flows; audit current webhook, template and messaging permissions before reusing them.

## 6. Audit plan before implementation

Inspect the current `main` code and archived schema for:
- Bus fare calculation and the existing fixed/percentage ticket fee.
- Agency wallet/account model and admin/platform wallet/account model.
- Ledger posting rules and wallet balance derivation.
- Agency commission configuration and any existing settlement/payout job.
- Booking and ticket state transitions, QR generation, public ticket route and station validation.
- Wallet-funded and external-provider-funded checkout paths.
- SMS provider integration, WhatsApp Cloud API integration, templates, webhook verification and delivery logs.
- Handyman and nanny marketplace settlement/commission paths so they use the shared ledger without sharing bus-specific policy.

Trace each flow from checkout UI → API/service → payment intent → authoritative payment confirmation → ledger postings → ticket issuance → notifications → agency settlement/reconciliation.

## 7. Acceptance tests

At minimum, staging tests must cover:
- Self-booking and booking for another passenger.
- Wallet payment and external-provider payment.
- Correct agency fare and platform ticket-fee posting.
- Commission posting after its policy is approved.
- Insufficient wallet funds, payment failure, timeout and duplicate callback.
- Concurrent requests and duplicate booking prevention.
- Refund/cancellation and reversal of all relevant ledger allocations.
- Ticket public link and QR validation, including revoked/expired tickets.
- SMS success, retry and permanent failure.
- WhatsApp success, template rejection, retry and permanent failure.
- Passenger/purchaser recipient selection and consent.
- Agency/admin reconciliation against ledger totals.

**No production wallet, ledger, payment provider, SMS or WhatsApp configuration is changed by this requirements document.**


## 8. Initial verified code evidence (main, 2026-12-08)

The first source inspection found important existing rules, but they are not yet proven end-to-end ledger postings:

- `src/lib/bus/pricing.ts` defines a default fixed platform booking fee of **500 XAF per seat**.
- The same file defines a default **95% agency share** and **5% sub-agent share** of the base fare. The 5% sub-agent amount is only calculated when `isSubAgent` is true. When it is false, the current calculation returns 95% of the base fare to the agency and does not allocate the remaining 5% to the platform fee; that needs explicit investigation.
- `src/lib/bus/pricing.ts` computes `platformEarning` as the fixed/percentage booking fee. This is a calculation result only; it does not prove that a corresponding admin/platform wallet or ledger account exists or is credited.
- `src/lib/commission-engine.ts` independently defines the bus commission as **0% and inactive**, while its handyman and nanny defaults are 5%. This conflicts with the bus pricing module's 95% agency / 5% sub-agent distribution. We must identify which configuration is actually called by booking and settlement paths.
- `src/lib/payments/ledger.ts` currently writes payment intents and wallet ledger entries to Firestore and labels the provider `fapshi`; it is not yet the approved MariaDB-authoritative ledger.
- `src/lib/payments/placeholder.ts` exists and throws `Payments not enabled — Phase 2`. Its callers must be inventoried to identify payment-dependent modules currently disabled.
- `src/lib/boxo/boxo.settlement.ts` currently debits a Firestore wallet and writes a Firestore transaction for Boxo payments. `src/lib/boxo/adapters/esim.ts` documents Fapshi as its provider. This must be routed through the central payment service when the Maviance integration is implemented.
- No SMS adapter was found at the initially checked path `src/lib/notifications/sms.ts`; this is not proof that no SMS provider exists elsewhere. A repository-wide inventory is still required.

**Conclusion:** the 500 XAF booking fee and 95/5 split are visible in a pricing calculator, but the admin wallet, agency wallet credit, commission beneficiary, direct-booking remainder, and actual ledger postings are **not verified**. Do not change fee percentages or wallet balances until the complete booking → payment → ledger → settlement path is traced and reconciled.


## 9. Initial notification code evidence (main, 2026-12-08)

- `src/lib/whatsapp/triggers/bus.ts` already defines `notifyBusBookingConfirmed()`. It sends the `eatalyft_bus_booking_confirmed` WhatsApp template to `booking.passenger.phone` with passenger, booking reference, route, departure, boarding/dropoff points, seats, fare and operator. It also sends an admin alert.
- `src/lib/notifications.ts` already defines `BUS_TICKET_BOOKED`, `BUS_TICKET_CANCELLED` and `BUS_QR_CODE` events and maps bus events to WhatsApp templates.
- `src/lib/whatsapp/sendMessage.ts` is already the shared WhatsApp Cloud API sender. It supports template, text and media sends, retry/dead-letter handling, but currently persists WhatsApp delivery logs and dead letters in Firestore.
- `src/ai/flows/bus-notification-flow.ts` separately sends FCM boarding/departure notifications. It is a trip-status notification flow, not proof that the ticket PDF/QR is sent at purchase.
- The inspected bus WhatsApp trigger sends booking details, but its source does not itself attach a ticket image/PDF or public ticket URL. We must inspect its callers, template definition and ticket generation before changing it.
- A dedicated SMS sender was not found in the initial path inventory. The repository has notification and WhatsApp modules, but the SMS provider/channel must be searched and verified before adding another integration.

**Implementation direction:** retain and consolidate the existing WhatsApp sender rather than creating a duplicate WhatsApp client. Extend the notification domain with a provider-neutral SMS channel adapter, and move durable notification/delivery records to MariaDB with an outbox. The bus ticket-issued event should carry a secure public ticket URL and a generated ticket document/media reference. Verify that the event is emitted only after confirmed payment and successful ticket issuance.


## 10. Owner clarification — confirmed bus pricing and agency allocation (2026-12-08)

These decisions supersede the earlier default pricing examples in this document:

- Platform ticket fee: **200 XAF per seat**, added to the passenger's checkout total for each seat.
- Base ticket fare allocation: **100% to the transport agency's wallet/ledger account**.
- Remove the agency shop/sub-agent split entirely. There is one agency beneficiary for the full base fare.
- Bus commission remains **0% and inactive by default**.
- The bus commission setting must remain visible in the admin panel and editable for future activation. Editing the setting must not retroactively alter prior bookings; the applied rate and policy version must be snapshotted per transaction.
- The 200 XAF platform ticket fee is separate from the agency fare and is credited to the EataLyft platform/admin ledger account.
- Fee multiplication is per seat: for N seats, the platform fee is 200 × N XAF. The fee is not a single 200 XAF charge per booking.
- Example only: 2 seats with base fare 5,000 XAF each produce agency fare 10,000 XAF, platform ticket fee 400 XAF, checkout total 10,400 XAF before any separately applicable provider fee/tax. The agency receives 10,000 XAF; the platform account receives 400 XAF.

Implementation must remove the obsolete 500 XAF default and all 95%/5% agency/sub-agent allocation logic from active bus pricing/settlement paths. Keep historical records and migrations intact; do not rewrite prior transactions. The admin control should allow future commission configuration but remain disabled at 0% until explicitly enabled by an authorized admin.

**Acceptance test update:** one seat adds 200 XAF; multiple seats multiply it; the agency receives 100% of base fare; the platform account receives only the ticket fee while bus commission is disabled; commission admin settings are visible, editable, permission-controlled and transaction-snapshotted.
