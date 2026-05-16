# EataLyft — Superadmin Seed Instructions

## Prerequisites

Make sure `.env.local` contains:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

---

## Step 1 — Apply the migration

```bash
npx supabase db push
```

This adds `must_change_password` and `last_seen_at` columns to `public.profiles`.

---

## Step 2 — Run the seed script

```bash
npx ts-node supabase/seed.ts
```

Safe to run multiple times — it will skip auth creation if the account already exists and only sync the profile.

---

## Step 3 — Log in

Go to `/admin/login` and sign in with:

- **Email**: `superadmin@eatalyft.cm`
- **Password**: `Admin@1234!`

---

## Step 4 — Set your new password

You will be automatically redirected to `/admin/change-password`.

You **cannot** access the admin panel until you set a new password. No skip button is shown.

Password requirements:
- At least 8 characters
- At least one uppercase letter (A–Z)
- At least one number (0–9)
- At least one special character (`!@#$%^&*`)

---

## Step 5 — Access the admin panel

After setting your password you land on `/admin` with full superadmin access:

- Create and manage users across all roles
- View and adjust wallets
- Edit system settings
- Approve, reject, or suspend any account

---

## All Other Roles Are Unaffected

`must_change_password` defaults to `FALSE` for every self-registered user.
Drivers, agents, handymen, nannies, maids, hotel accounts, and customers
will **never** see the change-password screen unless an admin explicitly sets the flag.
