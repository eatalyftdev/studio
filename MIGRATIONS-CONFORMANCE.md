# MIGRATIONS-CONFORMANCE.md
# ============================================================================
# Conformance of supabase/migrations/* to MIGRATIONS-PROTOCOL.md
# Generated 2026-09-22 from the authoritative on-disk glob inventory
# (48 SQL files: 24 forward + 24 reverse). ASCII-7-bit only.
# ============================================================================

## Reverse-file conformance (each forward has a matching reverse; 24/24)

All 24 forward migrations now have a byte-verified reverse that references
only the exact identifiers the forward created. Full pairing (24/24):

- 001_schema.sql                          -> 001_schema_reverse.sql
- 002_rls.sql                             -> 002_rls_reverse.sql
- 003_wallet_rpc.sql                      -> 003_wallet_rpc_reverse.sql
- 004_maid_profiles_bookings.sql          -> 004_maid_profiles_bookings_reverse.sql
- 009_must_change_password.sql            -> 009_must_change_password_reverse.sql
- 20260605_auth_jwt_role_hook.sql         -> 20260605_auth_jwt_role_hook_reverse.sql
- 20260607_geo_functions.sql              -> 20260607_geo_functions_reverse.sql
- 20260607_geo_services.sql               -> 20260607_geo_services_reverse.sql
- 20260607_live_locations_v2.sql          -> 20260607_live_locations_v2_reverse.sql
- 20260607_rls_policies.sql               -> 20260607_rls_policies_reverse.sql
- 20260817_webhook_rls_realtime.sql       -> 20260817_webhook_rls_realtime_reverse.sql
- 20260820_dashboard_media_storage.sql    -> 20260820_dashboard_media_storage_reverse.sql
- 20260820_payments_firebase_ref_unique.sql -> 20260820_payments_firebase_ref_unique_reverse.sql
- 20260920_hotels.sql                     -> 20260920_hotels_reverse.sql
- 20260920_kyc_didit.sql                  -> 20260920_kyc_didit_reverse.sql
- 20260920_listings.sql                   -> 20260920_listings_reverse.sql
- 20260920_locations.sql                  -> 20260920_locations_reverse.sql
- 20260920_multi_currency.sql             -> 20260920_multi_currency_reverse.sql
- 20260920_otp_signup.sql                 -> 20260920_otp_signup_reverse.sql
- 20260921_notifications.sql              -> 20260921_notifications_reverse.sql
- 20260922_listings_phase4.sql            -> 20260922_listings_phase4_reverse.sql
- 20260923_notify_admin.sql               -> 20260923_notify_admin_reverse.sql
- 20261000_google_apple_provider_columns.sql -> 20261000_google_apple_provider_columns_reverse.sql
- 20261001_integration_status.sql         -> 20261001_integration_status_reverse.sql

## Fixes applied this session (byte-true, no column dropped)

1. FIXED `20261000_google_apple_provider_columns_reverse.sql` - the prior
   draft referenced WRONG identifiers: it dropped `profiles_google_uid_idx` /
   `profiles_apple_uid_idx` (which do not exist) and dropped
   `provider_signin_allowed(bigint)` while the forward declares
   `provider_signin_allowed(p_role text)`. Corrected to drop
   `idx_profiles_google_uid`, `idx_profiles_apple_uid` and
   `provider_signin_allowed(text)`. Idempotent (DROP IF EXISTS). Touches no
   other column.

2. AUTHORED 13 net-new reverses for the legacy forward files (all identifiers
   byte-read from the on-disk forwards this session, never from memory):
   `001_schema`, `002_rls`, `003_wallet_rpc`, `004_maid_profiles_bookings`,
   `009_must_change_password`, `20260605_auth_jwt_role_hook`,
   `20260607_geo_functions`, `20260607_geo_services`,
   `20260607_live_locations_v2`, `20260607_rls_policies`,
   `20260817_webhook_rls_realtime`, `20260820_dashboard_media_storage`,
   `20260820_payments_firebase_ref_unique`.

3. Verified pre-existing `20261001_integration_status_reverse.sql` correct:
   drops only public.integration_status (policies drop with the table).

## Rule #1 guard (nothing dropped/renamed/retyped)

Every reverse references the EXACT identifiers the forwards created and uses
`DROP ... IF EXISTS`, so it cannot touch a column it did not add. For the RLS
-reverse pair (002_rls) the reverse also re-disables RLS on the tables that
forward enabled, matching the same pre/forward state transition.

## RLS conformance (grep-verified on disk)

- 20260820_dashboard_media_storage.sql: `media_assets` RLS enabled  [OK]
- 20261001_integration_status.sql:      `integration_status` RLS enabled  [OK]
- Remaining tables: RLS enabled in 002_rls.sql / 20260607_rls_policies.sql
  / 20260817_webhook_rls_realtime.sql per feature migration (policy-only
  files). Full per-table RLS matrix is in SCHEMA-CONSOLIDATION-DIFF.md.