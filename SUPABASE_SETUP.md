# EataLyft Horizon — Supabase Setup Guide

Complete step-by-step guide to stand up the Supabase backend and cut over from Firebase.

---

## Step 1 — Create a Supabase Project

1. Go to [https://supabase.com/dashboard](https://supabase.com/dashboard)
2. Click **New Project**
3. Choose your organisation, set a **Project Name** (e.g. `eatalyft-prod`), and pick a **strong database password** — save it securely.
4. Select a region close to Cameroon (closest option: **eu-west-1** or **me-central-1**)
5. Wait ~2 minutes for the project to provision.

---

## Step 2 — Copy Your Keys

In your Supabase Dashboard → **Project Settings → API**:

| Variable | Where to find it |
|---|---|
| `SUPABASE_URL` | "Project URL" |
| `SUPABASE_ANON_KEY` | "anon public" key |
| `SUPABASE_SERVICE_ROLE_KEY` | "service_role secret" key — treat like a root password |
| `SUPABASE_DB_URL` | Project Settings → Database → Connection String (URI) — use the **Pooler** URI for serverless |

In Supabase Dashboard → **Project Settings → Auth → SMTP** (optional but recommended):
- Connect your Mailgun SMTP to send transactional emails for auth (password reset, magic link).

---

## Step 3 — Set Environment Variables

Copy `.env.example` → `.env.local` and fill in **every** variable.

For Replit: go to **Secrets** and add each key individually.

Minimum required secrets to make auth and Edge Functions work:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
SUPABASE_DB_URL=postgresql://postgres:[PASSWORD]@db.your-project.supabase.co:5432/postgres
```

---

## Step 4 — Install Supabase CLI

```bash
npm install --save-dev supabase
```

Or globally:

```bash
npm install -g supabase
```

Log in:

```bash
npx supabase login
```

Link to your project:

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
# Your project ref is in the URL: https://supabase.com/dashboard/project/YOUR_PROJECT_REF
```

---

## Step 5 — Run Migrations

Push all migrations to your Supabase database in order:

```bash
npx supabase db push
```

This runs (in order):
1. `supabase/migrations/001_schema.sql` — All tables, enums, triggers, seed data
2. `supabase/migrations/002_rls.sql` — Row Level Security policies
3. `supabase/migrations/003_wallet_rpc.sql` — Atomic wallet RPCs

Verify in **Supabase Dashboard → Table Editor** that these tables exist:
- `profiles`, `wallets`, `wallet_transactions`, `app_settings`
- `driver_profiles`, `agent_profiles`, `handyman_profiles`, `nanny_profiles`
- `hotel_profiles`, `vendor_profiles`
- `role_permissions`, `audit_logs`, `auth_sessions`

---

## Step 6 — Deploy Edge Functions

```bash
npx supabase functions deploy --all
```

This deploys:
- `create-user-by-admin` — Admin God Mode user creation
- `delete-user-by-admin` — Full cascade user deletion
- `wallet-operation` — Atomic credit/debit (calls `update_wallet_balance` RPC)
- `sync-settings` — Flat settings map for app boot

Verify in **Supabase Dashboard → Edge Functions** that all 4 appear with status **Active**.

Set Edge Function secrets (these are separate from project-level env vars):

```bash
npx supabase secrets set SUPABASE_SERVICE_ROLE_KEY=eyJ...
npx supabase secrets set MAILGUN_API_KEY=key-...
npx supabase secrets set MAILGUN_DOMAIN=mg.eatalyft.cm
```

---

## Step 7 — Enable Realtime

In **Supabase Dashboard → Database → Replication**:

Enable Realtime on these tables (needed to replace Firestore `onSnapshot` listeners):

| Table | Why |
|---|---|
| `profiles` | Admin panel live user list |
| `wallets` | Live balance updates in dashboards |
| `wallet_transactions` | Transaction history feed |
| `app_settings` | Hot-reload config without restart |
| `audit_logs` | Admin audit stream |

```bash
# Or via SQL:
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.wallets;
ALTER PUBLICATION supabase_realtime ADD TABLE public.wallet_transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.app_settings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_logs;
```

---

## Step 8 — Configure Auth Settings

In **Supabase Dashboard → Authentication → Settings**:

1. Set **Site URL** to `https://eatalyft.cm` (or your Replit preview URL in dev)
2. Add **Redirect URLs**: `https://eatalyft.cm/**`, `https://*.replit.dev/**`
3. Enable **Email confirmations** = OFF (admin-created users are auto-confirmed)
4. Optionally configure **SMTP** for branded transactional emails (Mailgun)
5. Set **JWT expiry** to `604800` (7 days) to match Firebase session behaviour

---

## Step 9 — Run the Firebase → Supabase Migrator

> **This step is for Phase 2 — data migration.** Skip if setting up a fresh environment.

The one-click migrator script reads every Firestore collection and inserts rows into Supabase.

```bash
# Coming in Prompt 2 — Migration Script
node scripts/firebase-to-supabase-migrator.js
```

Prerequisites:
- Firebase Admin SDK credentials configured (`FB_PROJECT_ID`, `FB_CLIENT_EMAIL`, `FB_PRIVATE_KEY`)
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set
- All migrations already applied (Step 5)

---

## Step 10 — Verify End-to-End

1. Open your app and create a test account via the signup flow.
2. Check **Supabase → Table Editor → profiles** — the row should appear.
3. Check **Supabase → Table Editor → wallets** — a wallet row should be created automatically.
4. Test the Admin God Mode panel — create a driver account, verify rows appear in `profiles` and `driver_profiles`.
5. Test wallet credit via `wallet-operation` Edge Function using the Supabase dashboard **Edge Functions → Invoke**.

---

## Firestore Path → Supabase Table Mapping

| Firebase Path | Supabase Table / Key |
|---|---|
| `/users/{uid}` | `public.profiles` |
| `/wallets/{uid}` | `public.wallets` |
| `/drivers/{uid}` | `public.driver_profiles` |
| `/agents/{uid}` | `public.agent_profiles` |
| `/handymen/{uid}` | `public.handyman_profiles` |
| `/nannies/{uid}` | `public.nanny_profiles` |
| `/maids/{uid}` | `public.nanny_profiles` (service_type='cleaning') |
| `/hotels/{uid}` | `public.hotel_profiles` |
| `/vendors/{uid}` | `public.vendor_profiles` |
| `/audit_logs/{id}` | `public.audit_logs` |
| `system/settings/maintenance/main` | `app_settings` key `maintenance_enabled` / `maintenance_message` |
| `system/settings/rides/config` | `app_settings` key `rides_tiers` |
| `system/settings/loyalty/config` | `app_settings` keys `loyalty_*` |
| `system/settings/commissions/rates` | `app_settings` keys `commission_*` |
| `system/settings/tax/config` | `app_settings` keys `tax_*` |
| `system/settings/finance/config` | `app_settings` keys `finance_*` |
| `system/settings/features/*` | `app_settings` keys `feature_*` |
