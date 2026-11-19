# SCHEMA_TO_PORT.md — kept modules → Laravel migrations

Kept services: agencies, hotels, eSIMs, Boxo (games, gift cards), auth, roles, KYC, notifications, FX/locations/listings, shared UI.

## agencies
- agencies (id, slug, name, branch fields, commission rules)
- agency_branches (agency_id, city, ...)
- agency_payouts, agency_commissions (payment columns: amount, currency, status, provider_ref) — retain for Phase 2

## hotels
- hotel_properties, hotel_rooms, hotel_rate_plans
- hotel_availability (per-night)
- hotel_bookings (idempotent key, guest, amounts, currency, status, payment_ref, commission, payout)
- hotel_reviews (completed-stay only)
- hotel_holds (15-min)
- Payment-related columns to retain: booking_amount, currency, payment_reference, commission_amount, payout_amount, payout_status

## eSIMs
- esim_products, esim_orders (amount, currency, payment_ref, status)

## gift cards
- gift_card_products, gift_card_purchases (amount, currency, payment_ref, status, recipient)

## Boxo (games)
- boxo_orders (payment_id, amount, currency, status)
- game_wallets (balance, currency)
- boxo_refunds (payout_id, amount, status)

## auth/roles
- users, roles, permissions, model_has_roles (spatie)
- auth_sessions, otp_requests, otp_blocks, signup_sessions, reserved_phones

## KYC
- kyc_profiles, kyc_sessions, kyc_results, kyc_webhook_events, kyc_review_actions, kyc_tier_limits
- integration_credentials (vault)

## FX
- currencies, exchange_rates, exchange_rate_history, fx_margins, country_currency_map, user_currency_preferences, wallet_balances

## locations/listings
- countries, cities, neighborhoods
- listings (PostGIS), inquiries, reports, viewings, listing_photos

## notifications
- notifications, notification_preferences

## Payment-related columns retained across kept modules
hotels: booking_amount, currency, payment_reference, commission_amount, payout_amount, payout_status
eSIMs: amount, currency, payment_reference
gift cards: amount, currency, payment_reference, recipient
agencies: commission_amount, payout_amount, payout_status, currency
Boxo: amount, currency, payment_id, refund_payout_id
All payment execution deferred to Phase 2 via PaymentPlaceholder.