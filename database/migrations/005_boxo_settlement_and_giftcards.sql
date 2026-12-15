-- Boxo settled-intent amounts. Money is integer minor units
-- (100 minor = 1 XAF), consistent with 004.
-- Gift-card redemptions live in Firestore `giftcard_redemptions/{id}`
-- (see src/lib/giftcards/service.ts) and are credited through the
-- idempotent Firestore wallet ledger (src/lib/wallet/ledger.ts).

ALTER TABLE boxo_order_intents
  ADD COLUMN wholesale_amount_minor BIGINT NULL,
  ADD COLUMN markup_amount_minor BIGINT NULL,
  ADD COLUMN customer_total_amount_minor BIGINT NULL;
