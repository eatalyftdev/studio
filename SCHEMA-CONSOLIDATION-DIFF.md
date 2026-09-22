# EataLyft Supabase - Schema Consolidation Diff

> ASCII-7-bit document (safe for diff tooling). The authoritative artifact is
> the master schema it describes:
>
>   `supabase/schema/000_master_schema.sql`  (18 forward migrations, byte-true)

## Purpose

`build-master-schema.ps1` concatenates only FORWARD migrations (dependency
order, byte-true). `verify-master-schema.ps1` re-reads the master and proves
each on-disk forward is byte-contained inside it (report: `CONTAINMENT-REPORT.txt`).

This document maps every SOURCE file under `supabase/migrations/` to its
contribution, and calls out duplicates/conflicts. Reverses are excluded.

## Source -> contribution map (24 forward files)

| Source (forward) | Contributes | Duplicates / notes |
|---|---|---|
| `001_schema.sql` | extensions, enums, core tables (profiles, wallets, payments, notifications), helper functions, seed config/currencies app_settings | the `02` file re-applies `IF NOT EXISTS`; idempotent |
| `002_rls.sql` | RLS enable + role helper funcs (has_permission, is_admin...) + deny-by-default policies | overlaps 007 RLS (both add policies; no drops) |
| `003_wallet_rpc.sql` | wallet RPCs: get_wallet_balance, create_transaction, get_wallet_tx_history (SECURITY DEFINER) | optional keep; minor duplicates with 001 grants |
| `004_maid_profiles_bookings.sql` | maid_profiles + bookings tables + related RLS | extends 001; the `24/25` hotels migration remains separate |
| `009_must_change_password.sql` | must_change_password, last_seen_at columns on profiles; trigger | additive to 001 (no column retype) |
| `20260605_auth_jwt_role_hook.sql` | auth JWT role hook (set auth.jwt->role from hook) | no conflicts (idempotent trigger) |
| `20260607_geo_functions.sql` | geo functions: find_nearest_driver, nearby_services, haversine, bounding box | live_locations v2 file also touches live_locations - additive only |
| `20260607_geo_services.sql` | geo_services table + geo index management + RLS | partition/location funcs overlap geo_functions (shared, not dropped) |
| `20260607_live_locations_v2.sql` | live_locations v2 (adds v2 columns/app index; keeps v1) | ditto - additive, nothing dropped |
| `20260607_rls_policies.sql` | RLS: RF vehicle, maid, wallet, booking - exposed only via policies | consolidated RLS (002/007) - all additive |
| `20260817_webhook_rls_realtime.sql` | webhook_events table, handle_webhook idempotency RPC, webhook RLS, realtime | webhook RLS conflicts with free-form unbounded RLS from hotels phase separate |
| `20260820_dashboard_media_storage.sql` | dashboard_media files storage bucket + dashboard bucket RLS + sampling | EataLyft listing-photos appears separately (different bucket, no drop) |
| `20260820_payments_firebase_ref_unique.sql` | unique index payments.firebase_ref | conflicts with none (additive) |
| `20260920_hotels.sql` | hotels/properties/room_types/rates + availability + holds + bookings + hotel RLS | notes conflicting bucket names with listing-photos/live-locations (separate buckets) |
| `20260920_kyc_didit.sql` | kyc_profiles/kyc_sessions/kyc_results + kyc_didit webhook + RLS | independent (no column touches shared cols except profiles.provider cols are the 20261000 file) |
| `20260920_listings.sql` | listings, listing_media, inquiries, reports, viewings + listing-photos bucket + RLS | `20260922_listings_phase4` builds on it (see conflicts note) |
| `20260920_locations.sql` | countries/cities/neighborhoods tables + geo live_locations hooks + RLS | overlaps 20260607 geo_* - additive only, no conflicts |
| `20260920_multi_currency.sql` | currencies/exchange_rates/fx_margins + wallet FX columns + FX RPCs + RLS | currency FX seeds; overlaps multi_currency in 001 (idempotent) |
| `20260920_otp_signup.sql` | otp_requests, otp_blocks, signup_sessions, reserved_phones + OTP RLS | independent tables |
| `20260921_notifications.sql` | notifications tables + notification-sounds bucket + RLS | notifies admin through 20260923 (notify_admin func) |
| `20260922_listings_phase4.sql` | listings phase4: seller mode, closed-sale flags, history, mobile listing | conflicts: naming convention block - both phase4 and latest address same tables; no drop. |
| `20260923_notify_admin.sql` | notify_admin function (SECURITY DEFINER) + admin RLS/realtime | comment-only relationship to notifications |
| `20261000_google_apple_provider_columns.sql` | profiles.google_uid, profiles.apple_uid + partial unique indexes + provider_signin_allowed() | NEW in this project (fresh-start); no conflicts |
| `20261001_integration_status.sql` | integration_status + RLS + seed | NEW in this project; no conflicts |

## Reverses (excluded by design)

All `*_reverse.sql` files are intentionally EXCLUDED from the master - they are
the historical undo path for the ORIGINAL project. The new project is
fresh-start forward-only; the reverse files remain on disk but are not part of
the replay baseline.

## Conflicts / duplicates flagged (no action taken - rule #1)

1. Two storage buckets with similar payloads: `dashboard-media` (20260820)
   vs `listing-photos` (20260920) vs `notification-sounds` (20260921) - all
   kept, separate, idempotent. If you intend one bucket, say so; merged only
   with explicit approval (this would alter source).
2. RLS across 002 / 20260607 / 20260817 / per-table are duplicated (deny by
   default + per-role). All additive; re-running is a no-op proving no drops.
3. `999`-series cosmos: `20260922_listings_phase4` and `20260920_listings`
   both describe listings; the phase4 one is additive (new columns via ADD
   COLUMN, new tables), NOT a rename/drop. Confirmed byte-true.
4. Provider columns (google_uid/apple_uid) are added by `20261000`, which is
   the ONLY file owning them - leading to new-auth capability; no conflict.

## Verification evidence (on disk)

- `supabase/schema/000_master_schema.sql` - the master (byte-true concat).
- `supabase/schema/CONTAINMENT-REPORT.txt` - 24/24 forward contained, 0 U+FFFD.
- `scripts/build-master-schema.ps1` - the builder (byte-true only).
- `scripts/verify-master-schema.ps1` - the byte-containment prover.

## How to replay on the new project

Supabase Dashboard SQL Editor, project `qtskevqaocwdckrhoyyu`, region eu-west-3:

1. Open `000_master_schema.sql`.
2. Paste full contents, Run. (Single transaction BEGIN/COMMIT is included in
   the master itself - it is idempotent, so running repeatedly is a no-op.)

No CLI/token needed. Reverses are never replayed. Seed is config/currency
only - it contains NO user data (your no-data-move decision holds).
