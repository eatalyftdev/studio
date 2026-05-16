# EataLyft — Superadmin Seed Instructions

> **Note:** Do not use `npx supabase db push` — the Supabase CLI is not linked to this project.
> Use the steps below instead.

---

## Prerequisites

Make sure your environment has these four variables set:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_DB_URL=postgresql://postgres:password@db.your-project.supabase.co:5432/postgres
```

---

## Step 1 — Apply the migration (choose one method)

### Method A — Script (recommended)

```bash
npx ts-node supabase/apply-migration.ts
```

This adds `must_change_password` and `last_seen_at` to `public.profiles` via direct PostgreSQL connection.

### Method B — Supabase SQL Editor (manual fallback)

Open your Supabase project → **SQL Editor** and paste:

```sql
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

ALTER TABLE public.profiles
  ALTER COLUMN must_change_password SET DEFAULT FALSE;
```

Click **Run**. ✅

---

## Step 2 — Run the seed script

```bash
npx ts-node supabase/seed.ts
```

Safe to run multiple times — it skips auth creation if the account already exists and only syncs the profile.

---

## Step 3 — Log in

Go to `/admin/login` and sign in with:

- **Email**: `superadmin@eatalyft.cm`
- **Password**: `Admin@1234!`

---

## Step 4 — Set your new password

You will be automatically redirected to `/admin/change-password`.

You **cannot** access the admin panel until you complete this step. There is no skip button.

Password requirements:
- At least 8 characters
- At least one uppercase letter (A–Z)
- At least one number (0–9)
- At least one special character (`!@#$%^&*`)

---

## Step 5 — Access the admin panel

After setting your password you land on `/admin` with full superadmin access.

---

## All Other Roles Are Unaffected

`must_change_password` defaults to `FALSE` for every self-registered user.
Drivers, agents, handymen, nannies, maids, hotel accounts, and customers
will **never** see the change-password screen unless an admin explicitly sets the flag.
