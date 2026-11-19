# PAYMENTS_SPEC.md — legacy payment rules (pre-purge reference)

Source: ARCHITECTURE.md §§4-5, 13, 15, 16. Archived before deletion.

## Fee percentages & rules
- XAF base currency; all monetary values integer minor units (XAF 0 decimals, others 2).
- FX quotes: spread + fixed fee + min/max; stale-rate refusal; HMAC-SHA256 signed quotes (TTL 60s, FX_QUOTE_SECRET else ADMIN_SECRET).
- Hotel bookings: commission + payout rows; manager payouts on check-out.
- Agency commissions/payouts (see agency section).

## Wallet / withdrawal limits
- One wallet doc per uid (balance + transactions).
- Per-currency balances (wallet_balances mirror).
- Cross-currency convert = international → KYC tier 2.
- KYC tiers 0/1/2 with XAF limits (kyc_tier_limits seeded).

## KYC tiers
- Tier 0/1/2 XAF limits; requireKycTier gating on wallet credit/debit/transfer/convert and payments initiate.

## Provider routing
- Notch Pay primary (MTN/ORANGE/CARD/WALLET); MeSomb fallback (MTN/ORANGE only) for drain.
- resolveGatewayForMethod: Notch configured → Notch; else MeSomb for mobile money; card/wallet → 503 on fallback.
- Reference: EATALYFT-<SERVICE>[-AGENCY][-BRANCH]-<ID>.

## Webhook/status states
- Notch: complete→success, failed|canceled|expired→failed, else processing.
- MeSomb: SUCCESSFUL|SUCCESS|COMPLETED|PAID→success, FAILED|FAIL|ERROR|CANCELLED|EXPIRED→failed, else processing.
- Amount/currency mismatch → review, no credit.
- Dedup via notchpay_events/mesomb_events unique event id.

## Currency & FX handling
- XAF base pegged EUR 655.957; ECB feed → beac_peg fallback; EUR pivot crosses.
- Per-currency minor-unit balances; FX quotes signed.

## Agency commission/payout rules
- Hotel bookings: commission rows + manager payouts; admin payout management.
- Listings: per-tier live caps; viewings/inquiries.

## Boxo/gift cards findings (audit)
- boxo.settlement.ts debits Eatalyft wallet in Firestore tx for settleable kinds (wallet, esim, giftcards, games, billpay, hotels).
- games adapter credits game wallet on payment success.
- refunds.ts issues Fapshi payouts (create_payout) as refunds.
- order-payments.ts + service-order.service.ts route through wallet + webhook.
- Gift cards marketing + use-gift-cards hook; purchase likely via payment flow.

Decision needed: keep Boxo settlement logic as PaymentPlaceholder stubs or remove entirely?

## Numeric values (extracted)
- Payout protocol fee default: 2.5% (src/app/payout/request/page.tsx:79)
- Driver platform fee: 25% of gross earnings (mobile/driver/app/(tabs)/earnings.tsx:43)
- Bus platform fee default: fixed 500 XAF/seat (src/lib/bus/pricing.ts:48)
- KYC tier limits: see legacy/schema/20260920_kyc_didit.sql:183 (values UNKNOWN without DB)
- FX spread/fixed fee/min/max: UNKNOWN (src/lib/fx/quotes.ts)
- Hotel/agency commission rates: UNKNOWN (src/lib/commission-engine.ts loads from config)
- Withdrawal/transfer limits, per-currency minimums: UNKNOWN
- Boxo settleable kinds: wallet, esim, giftcards, games, billpay, hotels (src/lib/boxo/boxo.settlement.ts:28)
- Fapshi used only for refund payouts (create_payout), separate from Notch/MeSomb (src/lib/boxo/refunds.ts)