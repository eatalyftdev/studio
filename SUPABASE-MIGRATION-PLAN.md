# Supabase Migration Plan — studio (EataLyft)

_Phase 1 deliverable (inventory + plan). Nothing here has been executed; nothing
touches the existing database. Verified against `ARCHITECTURE.md`, migration
file contents, and source grep at: `F:\Git Projects\studio`._

_Environment note: this session **cannot** create a new Supabase project
directly — no browser and no `supabase` CLI auth token are available here. Exact
manual steps for the only two human-gated actions (project creation, and the
final cutover `db push` / env swap) are given at the end. Everything up to
(but not including) executing against the new project is done by files._

---

## 1. Current state (verified)

- **Supabase is already present but niche.** It is explicitly **not** the
  primary datastore. Firebase (Auth + Firestore) is the source of truth; Supabase
  mirrors the payment sync + FX + KYC + OTP + notifications + hotels tables.
- **Existing wired clients:**
  - `src/lib/supabase/client.ts` — browser anon client (`NEXT_PUBLIC_SUPABASE_URL`,
    `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `createClient` from `@supabase/supabase-js`,
    `persistSession: true`).
  - `src/lib/supabase-server.ts` — server anon client (same two public vars).
  - `src/lib/supabase/admin.ts` — service-role client (`SUPABASE_SERVICE_ROLE_KEY`,
    `autoRefreshToken: false`, `persistSession: false`).
  - `src/lib/supabase/storage.ts` — storage upload client (anon, reads
    `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
  - `src/lib/supabase/server.ts` — `createServerSupabaseClient` + `createAdminSupabaseClient` (service role).
  - `src/lib/supabase/supabase-client.ts` — second browser anon wrapper.
  - `src/lib/supabase/s3-client.ts` — service-role S3-style storage wrapper.
  - `src/lib/supabase/admin.ts` vs `src/lib/supabase/admin.ts` — two admin wrappers.
- **Env keys in use** (`ENV-REGISTRY.md`):
  - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (boot: true)
  - `SUPABASE_SERVICE_ROLE_KEY` (server, boot: true)
  - `SUPABASE_SERVICE_ROLE_KEY` also read in `src/lib/health-checker.ts`,
    `src/lib/migration/engine.ts`, `src/app/api/admin/db-setup/route.ts`.
- **Storage buckets currently referenced:**
  - `avatars`, `food-images`, `product-images` — public reads
  - `documents` — private, service-role only (from `FOLDER_BUCKET` in `s3-client.ts`)
  - `media_assets` table + `media_bucket_*` storage policies (migration
    `20260820_dashboard_media_storage.sql`).
  - AWS S3 `AWS_S3_BUCKET` (`src/lib/s3-client.ts` / `storage.ts`) exists as a
    parallel path — **decision needed: S3 stays or is folded into Supabase
    storage** (flagged, not guessed).

## 2. Inventory — rewrite targets (complete list from migration dir)

```
01_schema.sql                   profiles, roles, permissions, sessions, wallets,
                                wallet_transactions, audit_logs, app_settings,
                                role_permissions, triggers (updated_at, handle_new_user)
02_rls.sql                      RLS enable + is_admin()/is_superadmin()/has_permission(),
                                profile/wallet/audit/settings policies
03_wallet_rpc.sql               update_wallet_balance, credit_points, redeem_points,
                                admin_adjust_wallet
04_maid_profiles_bookings.sql   maid_profiles, bookings (+ RLS + policies)
05_admin_profile_audit.sql      admin profile + audit
06_driver_profiles.sql          driver_profiles
07_agent_profiles.sql           agent_profiles
08_vendor_profiles.sql          vendor_profiles
09_must_change_password.sql      must_change_password on profiles
10_delivery_agents.sql          delivery_agents (+ reverse)
11_driver_profiles_geo.sql      driver geo columns
12_handyman_profiles.sql        handyman_profiles
13_nanny_profiles.sql           nanny_profiles
14_hotel_profiles.sql           hotel_profiles
15_credentials_vault.sql        encrypted credential vault
16_fx_*.sql                     FX engine tables/functions
17_kyc_*.sql                    KYC/Didit tables, policies, gates
18_otp_*.sql                    OTP + signup tables
19_notifications_*.sql          notifications tables (RFC 8030 etc.)
20_checkout_gift_cards.sql      gift card tables
21_order_tracking.sql           order tracking events
22_ride_requests.sql            ride_requests + realtime
23_listings_*.sql               listings realtor marketplace (PostGIS)
24_hotels_*.sql                 hotels (properties/rooms/rates/bookings/holds)
25_live_locations.sql          live_locations + PostGIS functions
26_rls_policies.sql             all role/RLS policies
27_webhook_events.sql           webhook events + payments RLS/realtime
28_payments.sql                 payments (MeSomb)
29_menu_items.sql               menu items
30_complaints.sql               complaints
31_subscriptions.sql           subscriptions
```

## 3. Migration strategy — write NEW numbered idempotent files

Write fresh, dependency-ordered, idempotent migrations under
`supabase/migrations/` for the new project. They must be **replay-safe on an
empty database** (every `CREATE TABLE IF NOT EXISTS` / `CREATE OR REPLACE` /
`DROP ... IF EXISTS` / `DO $$` guard — no bare `CREATE TABLE`).

Order (each file self-contained + safe to re-run):
1. `extensions` — `uuid-ossp`, `pgcrypto`, `postgis` (used by live_locations +
   listings + find_nearest_*).
2. `auth_helpers` + `public.jwt`-based role functions (custom_access_token_hook).
3. `tables` in dependency order (profiles → role tables → wallets →
   wallet_transactions → audit_logs → driver/agent/vendor/maid/handyman/nanny/
   hotel profiles → bookings → live_locations → rides → orders → payments →
   webhook_events → notifications → kyc → fx → listings → hotels).
4. RLS (enable on every table) + policies (deny-by-default; authenticated
   self-scoped; admin/service-wide; never public write).
5. Functions/triggers: `handle_new_user`, `update_updated_at`,
   `custom_access_token_hook`, `is_admin/is_superadmin/has_permission`,
   `find_nearest_driver/agent`, `update_my_location`, `credit_points`,
   `update_wallet_balance`, `mark_webhook_processed`, `hold_hotel_inventory`.
6. Seeds: currencies (17), non-sensitive roles/permissions, country map,
   admin default — **no user/production data, no secrets**.

## 4. Storage buckets + policies

| Bucket | Access | Notes |
|---|---|---|
| `avatars` | public read; owner write; service write | `2MB`, png/jpg/webp |
| `food-images` | public read; vendor write | `5MB` |
| `product-images` | public read; vendor write | `5MB` |
| `documents` / `kyc-docs` | private; service-role only; short signed URL | KYC artifacts |
| `receipts` | private; owner + admin read; service write | payment receipts |
| `listing-photos` | public read; realtor/realtor-manager write | PostGIS listings |
| `general-uploads` | private; owner + admins | misc |

Decisions deferred to owner (listed in §7, not guessed):
- Whether existing Firestore/Supabase file URLs need migration (fresh-start
  makes this moot).
- One of `storage.ts` / `s3-client.ts` stays (S3 parallel path) — default to
  Supabase storage for the new project, but do NOT remove S3 wiring until the
  upload path is verified against the new project.

## 5. Auth — Google + Apple via Firebase, synced to Supabase

- **Keep Firebase as the front door** (existing session JWTs + middleware
  unchanged). Add Google + Apple **Firebase providers** (manual console steps
  in §8 — cannot be automated from here).
- **On successful Google/Apple via Firebase:** reuse the existing session path
  (`/api/auth/session` mint + cookie) — no new auth flow.
- **Sync to Supabase profile:** on first Google/Apple sign-in, `upsert` the
  `profiles` row keyed by `firebase_uid`, copy `email`, set `role` (default),
  mirror via existing `handle_new_user` / admin insert path. **Follows the
  same rule as iOS OTP signup already implemented** (ARCHITECTURE §17): one
  entry, no duplicate sync code.
- **Collision rule (already in repo):** if the Google/Apple email matches an
  existing phone-OTP/email row in `profiles`, do NOT merge automatically — the
  existing v2 auth `usedBy` path already handles duplicate-identity resolution
  (Firebase handles it); Supabase sync must not create a second profile.

## 6. Env-driven toggles (never crash on unset integrations)

- `env.ts` (catalog): extend the registry with Google/Apple OAuth
  (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APPLE_SUPPORTED_*`) + Supabase
  storage keys — all **optional** (`required: false`), with `schema` guards so a
  missing key = `configured: false` **not** a 500.
- `integration_status`-style mapping: each provider exports
  `isConfigured` from the same registry; the UI (`third-party` admin page)
  renders `Active / Inactive (missing: KEY_1, KEY_2)` instead of throwing.
- `ENV-REGISTRY.md` + `.env.example` gain the new optional rows.

## 7. Owner decisions required before Phase 6 executes anything

1. Fresh start (new project, seed-only, no data move) — my default assumption,
   and the only option that avoids touching the existing DB while unverified.
2. New project name + region (Supabase console — manual).
3. S3 stays or folds into Supabase storage?
4. Which roles get Google/Apple (all? user/agent/vendor only?).

## 8. Exact manual steps (cannot be done from this environment)

1. **Create the Supabase project** (browser): `supabase.com/dashboard` → New
   project → name + region (pick closest to users, e.g. `eu-west` for CEMAC
   users) → set a strong DB password → save URL + anon + service-role + JWKS
   secrets to your vault. Jot the project ref (e.g. `abcde`).
2. **Google login** (console): Firebase → Authentication → Sign-in method →
   Google → enable → add `eatalyft.cm` + `studio-<ref>.vercel.app` to
   authorized domains → run the SDK `gsignin` flow on the PWA to capture the
   `NEXT_PUBLIC_FIREBASE_*` bits into your vault.
3. **Apple Sign-In** (Apple Developer portal — fully manual): enable App ID
   capability, create a Services ID + private key, add `NEXT_PUBLIC_FIREBASE_*`
   app id, then Firebase → Sign-in method → Apple → paste; provide the app
   for a one-line manual verification.
4. **After the above, on my go-ahead:** `npx supabase link --project-ref <ref>`
   → `npx supabase db push` the new migrations → run the storage policy
   migrations → point `NEXT_PUBLIC_SUPABASE_URL/ANON_KEY` + service role at the
   new project in `.env` → restart web + rebuild → verify a clean sign-in + a
   storage upload end to end. Old DB stays untouched. Rollback = flip env vars
   back (+ old project's migrations remain reversible in
   `supabase/migrations/*_reverse.sql`).

---

## Status: STOPPING for confirmation

The plan above is written around the existing, verified schema. Per your
instruction, I will **not execute any migration, storage policy, env write, or
cutover against any database** without your explicit go-ahead)Skip. Please
confirm: (a) fresh-start (no data move) vs data migration, (b) new project
name/region, (c) the S3-vs-Supabase-storage and role-scope decisions in §7.
