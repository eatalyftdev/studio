# EataLyft — Firebase → PostgreSQL Migration Guide

## Overview

This guide migrates **all Firebase Auth users, Firestore documents, and Firebase Storage files** into the Replit PostgreSQL database. The migration engine is resume-safe (checkpoint-based), dry-run capable, and never throws on individual record failures.

## Prerequisites

| Requirement | Status |
|---|---|
| Replit PostgreSQL provisioned | ✅ (DATABASE_URL set) |
| Full schema applied (migrations 001–012) | ✅ |
| Firebase Admin credentials | See Step 1 |
| AWS S3 bucket for storage | Optional |

---

## Step 1 — Set Environment Variables

Open Replit Secrets and add:

```
FIREBASE_SERVICE_ACCOUNT_JSON   # Full JSON string of your Firebase service account key
                                # (alternative: FB_PROJECT_ID + FB_CLIENT_EMAIL + FB_PRIVATE_KEY
                                #  are already set and will be used automatically)

# Optional — for storage transfer:
AWS_S3_BUCKET                   # Your S3 bucket name
AWS_ACCESS_KEY_ID               # Already set if configured
AWS_SECRET_ACCESS_KEY           # Already set if configured
AWS_REGION                      # e.g. us-east-1
```

> If `FIREBASE_SERVICE_ACCOUNT_JSON` is absent, the engine falls back to the
> individual `FB_PROJECT_ID`, `FB_CLIENT_EMAIL`, and `FB_PRIVATE_KEY` vars
> which are already in your secrets store.

---

## Step 2 — Seed the Superadmin (run first)

```bash
npx ts-node scripts/seed.ts
```

Creates the superadmin account in PostgreSQL:

| Field | Value |
|---|---|
| Email | `superadmin@eatalyft.com` |
| Password | `Eataly@Admin1!` |
| Role | `superadmin` |
| `must_change_password` | `true` |

> **Change the password immediately after your first login.**

---

## Step 3 — Dry Run (preview what will happen)

```bash
npx ts-node scripts/migrate.ts --dry-run
```

This will:
- Connect to Firebase and count every collection
- Print exactly what would be migrated
- Write **nothing** to the database

Review the output before proceeding.

---

## Step 4 — Run the Full Migration

```bash
npx ts-node scripts/migrate.ts
```

This executes all 12 phases in order:

| Phase | What it does |
|---|---|
| 0 | Preflight checks — connectivity, env vars, table existence |
| 1 | Firebase Auth users → PostgreSQL `profiles` + `wallets`; builds `uid_map.json` |
| 2 | Firestore `/users` + role collections → profile patches + extension tables |
| 3 | Operational roles (admins, dispatchers, accountants, sub-agents, influencers) |
| 4 | Agencies, stations, invites, fleet |
| 5 | Wallets (balance sync), transactions, payout/payment requests |
| 6 | All verticals: rides, parcels, bus, food, hotels, service jobs, orders |
| 7 | Chats, support tickets, promos, notifications, static content |
| 8 | Jarvis AI, WhatsApp, Elyft threads |
| 9 | Creators hub (stats, payouts, referrals, milestones, catalog) |
| 10 | App settings (from `/system/settings`), audit logs, system roles |
| 11 | Storage files: Firebase Storage → AWS S3 |
| 12 | Validation + `MIGRATION_REPORT.json` |

---

## Step 5 — Resume After Interruption

If the migration is interrupted, simply re-run it:

```bash
npx ts-node scripts/migrate.ts
```

Completed phases are recorded in `scripts/migration_progress.json` and will
be skipped automatically. The `uid_map.json` checkpoint means no Firebase
user will be created twice.

---

## Run a Single Phase

```bash
npx ts-node scripts/migrate.ts --phase 6
```

Useful for re-running a specific phase after fixing an error.

---

## Step 6 — Review the Report

After Phase 12 completes, check:

```
MIGRATION_REPORT.json       # Full counts, checksums, 10-user sample
scripts/migration_errors.json  # Any records that failed (never blocks migration)
```

A successful migration shows:
- `profiles count >= Firebase auth users count`
- `wallets count >= profiles count`
- All `uid_map` entries resolve correctly
- All required `app_settings` keys present

---

## Step 7 — Send Welcome Emails (optional)

After validation passes, send password-reset emails to all migrated users:

```bash
npx ts-node scripts/migrate.ts --send-emails
```

> This uses Mailgun (already configured). Each user receives a branded email
> asking them to set their password on the new platform.
> The `--send-emails` flag is **off by default** to prevent accidental sends.

---

## Rollback

The migration uses `ON CONFLICT DO NOTHING` everywhere — it is fully
**additive and idempotent**. To roll back:

1. Delete `scripts/migration_progress.json` and `scripts/uid_map.json`
2. Truncate the tables you want to reset:
   ```sql
   TRUNCATE public.profiles CASCADE;
   ```
3. Re-run from scratch

Or use Replit's checkpoint rollback from the panel.

---

## File Reference

| File | Purpose |
|---|---|
| `scripts/migrate.ts` | Main 12-phase migration engine |
| `scripts/seed.ts` | Superadmin seed |
| `scripts/firebase-export.ts` | All Firestore / Firebase Auth read helpers |
| `scripts/supabase-import.ts` | All PostgreSQL write helpers |
| `scripts/uid-map.ts` | Firebase UID ↔ PostgreSQL id mapping + disk checkpoint |
| `scripts/storage-transfer.ts` | Firebase Storage → AWS S3 transfer |
| `scripts/validator.ts` | Post-migration validation checks |
| `scripts/uid_map.json` | Auto-generated checkpoint (do not edit manually) |
| `scripts/migration_progress.json` | Phase completion checkpoint |
| `scripts/migration_errors.json` | Per-record failures (non-fatal) |
| `MIGRATION_REPORT.json` | Final validation report |

---

## Notes on the Replit PostgreSQL Adaptation

This migration targets **Replit PostgreSQL** (not Supabase), so:

- There is no `auth.users` table — Firebase Auth users are mapped directly
  to `public.profiles` with their Firebase UID stored in `firebase_uid`.
- User IDs are `TEXT` (UUID strings), not native PostgreSQL UUIDs.
- RLS helper functions use `current_setting('app.current_user_id', true)`
  instead of `auth.uid()`.
- Storage goes to **AWS S3** (already configured) instead of Supabase Storage.
- The running app connects as the `postgres` superuser, which bypasses RLS —
  so no code changes are needed for the existing app to keep working.
