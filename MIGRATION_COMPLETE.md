# EataLyft — Firebase → Supabase Migration Checklist

**Migration Project**: `mwrqparialiqdfgxiave.supabase.co`

---

## ✅ Completed (Prompts 1–4)

### Schema & Database
- [x] `scripts/supabase-schema.sql` — UUID PKs, ENUM types, 60+ tables, `auth.users` trigger auto-creates `profiles` + `wallets`
- [x] `scripts/010_rls_helpers.sql` — Helper functions: `is_admin()`, `is_superadmin()`, `get_my_role()`, `is_suspended()`
- [x] `scripts/011_rls_policies.sql` — 280+ RLS policies across all tables
- [x] Schema applied to Supabase (all tables created, all indexes applied)

### Migration Engine
- [x] `scripts/migrate.ts` — 12-phase migration engine (Firebase → Supabase)
  - Phase 1: Auth users (Firebase Auth → Supabase Auth)
  - Phase 2: Profiles 
  - Phase 3: Wallets + transactions
  - Phase 4: Food orders
  - Phase 5: Ride bookings
  - Phase 6: Parcel bookings
  - Phase 7: Bus bookings
  - Phase 8: Hotel bookings
  - Phase 9: Handyman + nanny jobs
  - Phase 10: Bus agency data
  - Phase 11: Messaging + notifications
  - Phase 12: Misc (promo codes, support tickets, etc.)
- [x] `scripts/seed.ts` — Seed script for dev/staging data
- [x] `scripts/storage-transfer.ts` — Firebase Storage → Supabase Storage (10 buckets)
- [x] `scripts/validator.ts` — Post-migration validation report
- [x] `scripts/supabase-import.ts` — Batch upsert helpers
- [x] `MIGRATION_INSTRUCTIONS.md` — Step-by-step runbook

### Supabase Library
- [x] `src/lib/supabase/client.ts` — Browser client (anon key)
- [x] `src/lib/supabase/admin.ts` — Service role client (server-only)
- [x] `src/lib/supabase/server.ts` — SSR server client (reads session cookies)
- [x] `src/lib/supabase/settings.ts` — App settings helpers

### Middleware & Auth
- [x] `middleware.ts` — Rewritten to use Supabase JWT from cookies (edge-safe, no network call)
  - 15-role enforcement
  - `must_change_password` → `/admin/change-password`
  - `status=suspended` → clears session, redirects to login
  - `status=pending` → `/auth/pending`
  - Wrong-role → own dashboard
  - Subdomain → apex redirect
- [x] Removed all 3 hardcoded superadmin UIDs (`pIjFp8ajD0ZLIE4rCqucJQFMQwZ2`)

### Edge Functions
| Function | Status | Purpose |
|---|---|---|
| `create-user-by-admin` | ✅ exists | Admin creates any-role user |
| `delete-user-by-admin` | ✅ exists | Admin soft-deletes user |
| `sync-settings` | ✅ exists | Sync app settings to DB |
| `wallet-operation` | ✅ exists | Credit/debit/refund wallet |
| `send-notification` | ✅ created | FCM push + persist notification row |
| `approve-user` | ✅ created | Admin approves/rejects pending user |
| `bus-booking` | ✅ created | Atomic seat reservation + booking |
| `jarvis-webhook` | ✅ created | Meta WhatsApp inbound webhook → Jarvis AI |

### Pages
- [x] `src/app/auth/pending/page.tsx` — Created: Realtime auto-redirect on approval + sign-out
- [x] `src/app/admin/change-password/page.tsx` — Exists: dark-theme password strength meter, Supabase auth update

---

## 🔧 Next Steps (Post-Migration)

### Run Migration
```bash
# 1. Apply schema (idempotent)
psql $SUPABASE_DB_URL < scripts/supabase-schema.sql
psql $SUPABASE_DB_URL < scripts/010_rls_helpers.sql
psql $SUPABASE_DB_URL < scripts/011_rls_policies.sql

# 2. Run migration engine
npx ts-node scripts/migrate.ts

# 3. Transfer Storage files
npx ts-node scripts/storage-transfer.ts

# 4. Validate
npx ts-node scripts/validator.ts
```

### Deploy Edge Functions
```bash
supabase functions deploy send-notification
supabase functions deploy approve-user
supabase functions deploy bus-booking
supabase functions deploy jarvis-webhook
```

### Required Environment Variables
| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel + `.env.local` | ✅ Set |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel + `.env.local` | ✅ Set |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel (server-only) | ✅ Set |
| `SUPABASE_DB_URL` | Scripts only | ✅ Set |
| `FCM_SERVER_KEY` | Edge Function secrets | For push notifications |
| `META_VERIFY_TOKEN` | Edge Function secrets | For WhatsApp webhook |
| `JARVIS_BRIDGE_URL` | Edge Function secrets | For Jarvis AI bridge |
| `JARVIS_API_KEY` | Edge Function secrets | For Jarvis AI bridge |

### Remaining Firebase → Supabase Work
The following 80+ `src/` pages still import `firebase/firestore` or `@/firebase`:
- All admin management pages (`/admin/**`)
- AI flow pages (`/api/ai/**`)
- Various hooks and utilities

**Recommended approach:**
1. Run the migration engine to populate Supabase with all Firebase data
2. Replace Firebase calls page-by-page (Supabase client is a near-identical API)
3. Disable Firebase Auth once all login flows route through Supabase
4. Archive Firebase project (keep billing active until full cutover verified)

### Supabase Realtime
Enable in Supabase Dashboard → Database → Replication for tables:
- `profiles` (for pending approval auto-redirect)
- `notifications`
- `chat_messages`
- `ride_bookings`
- `parcel_bookings`

---

## Architecture Notes

### Cookie Format
Supabase stores session as `sb-{projectref}-auth-token` (JSON with `access_token`).
Project ref: `mwrqparialiqdfgxiave`
Chunked format: `sb-mwrqparialiqdfgxiave-auth-token.0`, `.1`, etc.

### Role Source of Truth
User role is stored in:
1. `auth.users.user_metadata.role` (in JWT — fast, no DB query)
2. `public.profiles.role` (authoritative — use for writes and display)

Middleware reads from JWT (option 1) for zero-latency routing.
Pages should read from `profiles` table (option 2) for accuracy.

### Superadmin
No hardcoded UIDs anywhere. Superadmin identity is determined by:
- `profiles.role = 'superadmin'`
- `is_superadmin()` Postgres function (for RLS)
- `profile.role === 'superadmin'` in client code

---

*Generated: Prompt 4 of 4 — Firebase → Supabase Migration*
