# PURGE PLAN — Eatalyft legacy services & payments

Branch: `cleanup/purge-legacy` (tag `pre-purge-backup`). Read-only audit. No DB commands.

## Services to REMOVE
Rides, Food, Deliveries/Parcels, Vendors, ALL payments (wallet, ledger/transactions, Notch Pay, MeSomb, payouts, fees, webhooks, payment UI).

## Services to KEEP
agencies, hotels, eSIMs, Boxo (games, gift cards), auth, roles, KYC, notifications, shared UI.

## Files/directories to delete (by service)
### Rides
- src/lib/redis/services/rides.ts
- src/lib/whatsapp/triggers/ride.ts
- src/ai/flows/ride-status-flow.ts
- src/app/(app)/ride/**, src/app/(app)/rides/**
- src/app/api/rides/**, src/app/api/ride/**
- Any ride zones/fare config in app_remote_config (`ride_config`)

### Food
- src/lib/redis/services/food.ts
- src/lib/whatsapp/triggers/foodOrder.ts
- src/components/food-order-card.tsx
- src/app/(app)/food/**, src/app/api/food/**

### Deliveries/Parcels
- src/lib/whatsapp/triggers/parcel.ts
- src/app/(app)/parcel/**, src/app/api/parcel(s)/**

### Vendors
- src/lib/whatsapp/triggers/vendor.ts
- src/components/vendor/**, src/components/vendor-revenue-chart.tsx
- src/app/admin/management/vendors/**
- src/app/(app)/vendor/**

### Payments (all)
- src/lib/payments/** (reference, providers, webhook)
- src/lib/notchpay-service.ts
- src/lib/wallets.ts, src/lib/auth/wallet-service.ts, src/lib/fx/wallets.ts (wallet parts only — keep fx rates)
- src/components/wallet/**, src/components/sections/wallet.tsx, src/components/payments/**
- src/app/api/payments/**, src/app/api/wallet/**, src/app/api/transactions/**
- src/app/api/webhook/notchpay/**, src/app/api/webhook/mesomb/**
- src/app/payment/**, src/app/(app)/wallet/**
- Payment tables/migrations/seeds under supabase/migrations (payment-related)
- Payment env vars: NOTCHPAY_*, MESOMB_*, WALLET_*, payment provider keys

## KEPT-module dependencies on deleted code (proposed fixes)
- hotels booking: wallet debit/credit → PaymentPlaceholder (throws "Payments not enabled")
- agencies: payment sync → PaymentPlaceholder
- eSIM purchase: payment flow → PaymentPlaceholder
- gift cards: purchase flow → PaymentPlaceholder
- KYC gating on payments initiate → remove gate reference (no payments)
- FX wallet convert → PaymentPlaceholder
- Admin payment providers/routing registry pages → remove (payment admin gone)
- Admin deleted-accounts archive: keep (not payment)
- Notifications: keep (may reference payments → stub)

## Env vars to remove
NOTCHPAY_*, MESOMB_*, SUPABASE payment sync keys (keep mailgun?), WALLET_*, FX_QUOTE_SECRET if only used for wallet convert (keep for rates).

## Dependencies (packages) to remove
@hachther/mesomb, notchpay SDK (none — fetch), wallet libs unused.

## PaymentPlaceholder interface
Create src/lib/payments/placeholder.ts (single file) exporting `PaymentPlaceholder` that throws Error("Payments not enabled — Phase 2"). Replace all kept-module payment calls with it.

## Uncertain items (listed, not deleted)
- supabase/migrations payment tables: enumerate exact files before deletion
- roles: vendor, driver, delivery_agent role definitions — need audit
- translations keys for rides/food/parcels/vendors/wallet — enumerate

## Verification
Typecheck via tsc --noEmit; link check; unit tests. Cannot run DB. Await approval.