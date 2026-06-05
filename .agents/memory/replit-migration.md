---
  name: EataLyft Replit migration
  description: Key lessons and decisions from migrating EataLyft Horizon to Replit.
  ---

  ## SWC binary was corrupt on initial install
  The `@next/swc-linux-x64-gnu` binary had missing section headers (corrupt ELF).
  **Why:** npm install with --ignore-scripts skips post-install binary downloads; the file was present but corrupted.
  **How to apply:** If Next.js crashes with a Bus error (exit 135) on startup, run:
  `npm install @next/swc-linux-x64-gnu --ignore-scripts --no-audit`
  Then verify with: `node -e "require('@next/swc-linux-x64-gnu'); console.log('SWC OK')"`

  ## npm install flags required
  Must use `npm install --ignore-scripts --no-audit` — plain npm install fails/times out due to Replit security policy blocking `fast-xml-parser@4.5.3` and some Firebase/gRPC packages.
  **Why:** Security policy blocks certain package overrides; --ignore-scripts avoids blocked post-install scripts.

  ## Database: Replit PostgreSQL (heliumdb)
  App uses DATABASE_URL pointing to Replit's PostgreSQL. Schema was adapted from Supabase migrations:
  - Removed `auth.users` FK from profiles table (no Supabase auth.users in plain PG)
  - Removed RLS policies (auth.uid() not available); security enforced at API layer
  - bus_trips table used (not bus_schedules — the health checker was wrong, fixed)
  - All additional tables (bus_trips, bus_bookings, notifications, device_tokens, whatsapp_*, jarvis_*) pushed manually

  ## Auth: custom HS256 JWT session cookies
  App uses its own JWT session system via `jose` library, NOT Replit Auth or Supabase Auth UI.
  SESSION_JWT_SECRET is already configured. No migration of auth system needed.

  ## Health check services
  - website, firebase (degraded — optional), payment_api, rides_api, food_api, parcel_api, maps_api, wallet, bus → all UP
  - mailgun, s3, mesomb → DOWN (keys not set — these are optional payment/email/storage services)
  