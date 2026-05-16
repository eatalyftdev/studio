# EataLyft — Firebase → Supabase Migration Guide

## Overview

Migrates all Firebase Auth users, Firestore documents, and Firebase Storage
files into your Supabase project (`mwrqparialiqdfgxiave.supabase.co`).

The engine is **resume-safe** (checkpoint-based), **dry-run capable**, and
**never aborts** on individual record failures — every error is logged to
`scripts/migration_errors.json` and the run continues.

---

## Step 1 — Apply the Schema to Supabase

Run the full UUID-based schema migration (includes ENUMs, all tables, the
`handle_new_auth_user` trigger, indexes):

```bash
psql $SUPABASE_DB_URL < scripts/supabase-schema.sql
```

Then apply the RLS helper functions:

```bash
psql $SUPABASE_DB_URL < scripts/010_rls_helpers.sql
```

Then apply all 280+ RLS policies:

```bash
psql $SUPABASE_DB_URL < scripts/011_rls_policies.sql
```

> All three files are safe to re-run — they use `IF NOT EXISTS` and
> `DO NOTHING` guards throughout.

---

## Step 2 — Verify Required Env Vars

All of these must be set in Replit Secrets:

| Variable | Status |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ Set |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ Set |
| `SUPABASE_DB_URL` | ✅ Set |
| `FB_PROJECT_ID` | ✅ Set |
| `FB_CLIENT_EMAIL` | ✅ Set |
| `FB_PRIVATE_KEY` | ✅ Set |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Required for storage phase |

---

## Step 3 — Seed the Superadmin

Creates the superadmin in **Supabase Auth** (email-confirmed) and sets
up the profile + admin_profiles row:

```bash
npx ts-node --project scripts/tsconfig.json scripts/seed.ts
```

| Field | Value |
|---|---|
| Email | `superadmin@eatalyft.com` |
| Password | `Eataly@Admin1!` |
| Role | `superadmin` |
| `must_change_password` | `true` |

> **Change the password immediately after first login.**

---

## Step 4 — Dry Run (preview, no writes)

```bash
npx ts-node --project scripts/tsconfig.json scripts/migrate.ts --dry-run
```

Shows all Firestore collection counts, lists what would be created, and
writes nothing to Supabase.

---

## Step 5 — Run the Full Migration

```bash
npx ts-node --project scripts/tsconfig.json scripts/migrate.ts
```

### Phase breakdown

| Phase | What it does |
|---|---|
| 0 | Preflight: env vars, Supabase connectivity, Firestore counts |
| seed | Creates superadmin in Supabase Auth |
| 1 | Firebase Auth users → Supabase Auth (`admin.createUser`); builds `uid_map.json`. Trigger auto-creates `profiles` + `wallets` |
| 2 | Patches profiles from `/users`; creates role extension tables (driver, handyman, nanny, etc.) |
| 3 | Operational roles: admins, dispatchers, accountants, sub-agents, influencers |
| 4 | Agencies, stations, invites, fleet |
| 5 | Wallet balance sync, transactions, payout requests |
| 6 | All verticals: rides, parcels, bus, food, hotels, service jobs, orders |
| 7 | Chats, support, promos, notifications, static content |
| 8 | Jarvis AI, WhatsApp, Elyft threads |
| 9 | Creators hub (stats, payouts, referrals, milestones) |
| 10 | App settings, audit logs, system roles |
| 11 | Firebase Storage → Supabase Storage (avatars, documents, property-photos, bus-tickets, receipts) |
| 12 | Validation + `MIGRATION_REPORT.json` |

---

## Resume After Interruption

Simply re-run the command. Completed phases are checkpointed in
`scripts/migration_progress.json` and skipped automatically.

```bash
npx ts-node --project scripts/tsconfig.json scripts/migrate.ts
```

---

## Run a Single Phase

```bash
npx ts-node --project scripts/tsconfig.json scripts/migrate.ts --phase 6
```

---

## Step 6 — Send Welcome Emails (optional)

After Phase 12 validation passes, generate Supabase password-reset links
for every migrated user:

```bash
npx ts-node --project scripts/tsconfig.json scripts/migrate.ts --send-emails
```

Users click the link to set their password on the new platform.
**Off by default** — safe to run separately after verifying the migration.

---

## Review the Output Files

| File | Contents |
|---|---|
| `MIGRATION_REPORT.json` | Counts, balance checksums, 10-user sample |
| `scripts/uid_map.json` | Firebase UID → Supabase UUID mapping |
| `scripts/migration_progress.json` | Phase completion checkpoint |
| `scripts/migration_errors.json` | Per-record failures (non-fatal) |

---

## Script Reference

| File | Purpose |
|---|---|
| `scripts/supabase-schema.sql` | Full UUID-based schema for Supabase |
| `scripts/010_rls_helpers.sql` | RLS helper functions using `auth.uid()` |
| `scripts/011_rls_policies.sql` | All 280+ RLS policies |
| `scripts/seed.ts` | Superadmin seed via Supabase Auth Admin API |
| `scripts/migrate.ts` | 12-phase migration engine |
| `scripts/firebase-export.ts` | Firestore + Firebase Auth read helpers |
| `scripts/supabase-import.ts` | Supabase client write helpers |
| `scripts/uid-map.ts` | UID mapping + disk checkpoint |
| `scripts/storage-transfer.ts` | Firebase Storage → Supabase Storage |
| `scripts/validator.ts` | Post-migration validation |

---

## How the Trigger Works

The `handle_new_auth_user` function in `supabase-schema.sql` fires on every
`INSERT INTO auth.users`. When Phase 1 calls `supabase.auth.admin.createUser()`:

1. Supabase creates the user in `auth.users`
2. Trigger automatically inserts a row in `public.profiles` (role from `user_metadata.role`)
3. Trigger automatically inserts a row in `public.wallets` (balance = 0)

Phase 2 then patches the profiles with `firebase_uid`, `display_name`,
`photo_url`, and `custom_uid` from Firestore.

---

## Supabase Storage Buckets Created

| Bucket | Visibility | Firebase source |
|---|---|---|
| `avatars` | Public | `profile-photos/`, `avatars/` |
| `documents` | Private | `documents/`, `ids/`, `licenses/` |
| `property-photos` | Public | `property-photos/` |
| `bus-tickets` | Private | `bus-tickets/` |
| `receipts` | Private | `receipts/` |
| `migrated-files` | Private | Everything else |
