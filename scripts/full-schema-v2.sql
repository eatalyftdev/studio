-- ============================================================
-- EataLyft — Full Schema v2 Migration
-- Compiled from migrations 001–008 (Firestore → PostgreSQL)
-- Adapted for Replit PostgreSQL (no auth.users dependency)
-- Safe to run on top of existing init-db.sql schema
-- ============================================================

-- ── 001: ENUMS ───────────────────────────────────────────────

DO $$ BEGIN CREATE TYPE user_role AS ENUM (
  'superadmin','admin','accountant','dispatch',
  'agency_owner','sub_agent','influencer','creator',
  'driver','agent','handyman','nanny','maid',
  'hotel','vendor','customer'
); EXCEPTION WHEN duplicate_object THEN
  -- Add any missing values to existing enum
  BEGIN ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'superadmin'; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'accountant'; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'dispatch'; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'agency_owner'; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'sub_agent'; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'influencer'; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'creator'; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'maid'; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'vendor'; EXCEPTION WHEN others THEN NULL; END;
END $$;

DO $$ BEGIN CREATE TYPE account_status AS ENUM ('active','pending','suspended','incomplete');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE booking_status AS ENUM ('pending','confirmed','in_progress','completed','cancelled','refunded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE tx_type AS ENUM ('credit','debit','refund','fee','payout');
EXCEPTION WHEN duplicate_object THEN
  BEGIN ALTER TYPE tx_type ADD VALUE IF NOT EXISTS 'refund'; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TYPE tx_type ADD VALUE IF NOT EXISTS 'fee'; EXCEPTION WHEN others THEN NULL; END;
  BEGIN ALTER TYPE tx_type ADD VALUE IF NOT EXISTS 'payout'; EXCEPTION WHEN others THEN NULL; END;
END $$;

DO $$ BEGIN CREATE TYPE job_status AS ENUM ('open','assigned','in_progress','completed','cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE parcel_status AS ENUM ('pending','collected','in_transit','delivered','returned','cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE ticket_status AS ENUM ('open','in_progress','resolved','closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE invite_status AS ENUM ('pending','accepted','revoked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE payout_status AS ENUM ('pending','processing','paid','rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE notification_channel AS ENUM ('booking','wallet','approval','system','chat','promo','broadcast');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── 002: CORE IDENTITY ───────────────────────────────────────

-- Extend existing profiles table with new columns
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS custom_uid          TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS managed_agency_id   TEXT,
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_seen_at        TIMESTAMPTZ;

-- UID counter table (replaces /counters)
CREATE TABLE IF NOT EXISTS public.uid_counters (
  prefix TEXT PRIMARY KEY,
  seq    BIGINT NOT NULL DEFAULT 0
);
INSERT INTO public.uid_counters(prefix) VALUES
  ('DRV'),('HMN'),('NNY'),('MID'),('AGN'),('AGT'),
  ('CST'),('ADM'),('ACC'),('DSP'),('HTL'),('SUB'),('INF')
ON CONFLICT (prefix) DO NOTHING;

-- Role extension tables
CREATE TABLE IF NOT EXISTS public.maid_profiles (
  id           TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  services     TEXT[],
  experience_yrs INT DEFAULT 0,
  languages    TEXT[],
  rate_per_hour NUMERIC(10,2) DEFAULT 0,
  address      TEXT,
  is_available BOOLEAN DEFAULT FALSE,
  rating       NUMERIC(3,2) DEFAULT 0,
  total_jobs   INT DEFAULT 0,
  is_verified  BOOLEAN DEFAULT FALSE,
  account_status TEXT DEFAULT 'pending_approval'
);

CREATE TABLE IF NOT EXISTS public.agency_profiles (
  id            TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  agency_name   TEXT,
  region        TEXT,
  custom_uid    TEXT UNIQUE,
  is_active     BOOLEAN DEFAULT TRUE,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sub_agent_profiles (
  id         TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  agency_id  TEXT REFERENCES public.agency_profiles(id) ON DELETE CASCADE,
  station_id TEXT,
  is_active  BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.accountant_profiles (
  id TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.dispatcher_profiles (
  id TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.influencer_profiles (
  id              TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  referral_code   TEXT UNIQUE,
  total_referrals INT DEFAULT 0,
  tier            TEXT DEFAULT 'bronze'
);

CREATE TABLE IF NOT EXISTS public.admin_profiles (
  id          TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  permissions TEXT[] DEFAULT ARRAY[]::TEXT[],
  is_super    BOOLEAN DEFAULT FALSE
);

-- Saved addresses (replaces /users/{uid}/addresses)
CREATE TABLE IF NOT EXISTS public.user_addresses (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label      TEXT,
  address    TEXT NOT NULL,
  lat        NUMERIC(10,7),
  lng        NUMERIC(10,7),
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Payment methods (replaces /users/{uid}/payment_methods)
CREATE TABLE IF NOT EXISTS public.payment_methods (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  provider   TEXT,
  last_four  TEXT,
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- System roles (replaces /roles)
CREATE TABLE IF NOT EXISTS public.system_roles (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name        TEXT UNIQUE NOT NULL,
  permissions TEXT[] DEFAULT ARRAY[]::TEXT[],
  is_system   BOOLEAN DEFAULT FALSE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Agency stations
CREATE TABLE IF NOT EXISTS public.agency_stations (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  agency_id  TEXT NOT NULL REFERENCES public.agency_profiles(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  city       TEXT,
  address    TEXT,
  is_active  BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Agency invites
CREATE TABLE IF NOT EXISTS public.agency_invites (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  agency_id    TEXT NOT NULL REFERENCES public.agency_profiles(id) ON DELETE CASCADE,
  email        TEXT NOT NULL,
  role         TEXT DEFAULT 'sub_agent',
  status       invite_status DEFAULT 'pending',
  accepted_by  TEXT REFERENCES public.profiles(id),
  created_by   TEXT REFERENCES public.profiles(id),
  expires_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Fleet
CREATE TABLE IF NOT EXISTS public.fleet (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  agency_id  TEXT NOT NULL REFERENCES public.agency_profiles(id) ON DELETE CASCADE,
  name       TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.fleet_assets (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  fleet_id    TEXT NOT NULL REFERENCES public.fleet(id) ON DELETE CASCADE,
  agency_id   TEXT NOT NULL REFERENCES public.agency_profiles(id),
  asset_type  TEXT,
  description TEXT,
  plate       TEXT,
  status      TEXT DEFAULT 'active',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ── 003: FINANCIAL ───────────────────────────────────────────

-- Extend wallets table
ALTER TABLE public.wallets
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'XAF';

CREATE TABLE IF NOT EXISTS public.platform_fees (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  entity_type TEXT NOT NULL,
  entity_id   TEXT NOT NULL,
  amount      NUMERIC(14,2) NOT NULL,
  currency    TEXT DEFAULT 'XAF',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payout_requests (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id      TEXT NOT NULL REFERENCES public.profiles(id),
  amount       NUMERIC(14,2) NOT NULL,
  method       TEXT,
  status       payout_status DEFAULT 'pending',
  processed_by TEXT REFERENCES public.profiles(id),
  note         TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_requests (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT NOT NULL REFERENCES public.profiles(id),
  amount     NUMERIC(14,2) NOT NULL,
  provider   TEXT,
  reference  TEXT,
  status     TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.webhook_logs (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  provider   TEXT,
  event_type TEXT,
  payload    JSONB,
  status     TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name        TEXT NOT NULL,
  price       NUMERIC(10,2),
  currency    TEXT DEFAULT 'XAF',
  interval    TEXT,
  features    JSONB,
  is_active   BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ride_subscriptions (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id    TEXT REFERENCES public.subscription_plans(id),
  status     TEXT DEFAULT 'active',
  started_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── 004: VERTICALS ───────────────────────────────────────────

-- Rides
CREATE TABLE IF NOT EXISTS public.rides (
  id                    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  custom_uid            TEXT UNIQUE,
  user_id               TEXT NOT NULL REFERENCES public.profiles(id),
  driver_id             TEXT REFERENCES public.profiles(id),
  pickup_address        TEXT,
  pickup_lat            NUMERIC(10,7),
  pickup_lng            NUMERIC(10,7),
  dropoff_address       TEXT,
  dropoff_lat           NUMERIC(10,7),
  dropoff_lng           NUMERIC(10,7),
  route_distance_meters INT,
  route_duration_secs   INT,
  route_polyline        TEXT,
  fare_xaf              NUMERIC(10,2),
  status                booking_status DEFAULT 'pending',
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW()
);

-- Parcels
CREATE TABLE IF NOT EXISTS public.parcels (
  id                    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  custom_uid            TEXT UNIQUE,
  user_id               TEXT NOT NULL REFERENCES public.profiles(id),
  agent_id              TEXT REFERENCES public.profiles(id),
  pickup_address        TEXT,
  dropoff_address       TEXT,
  route_distance_meters INT,
  route_duration_secs   INT,
  route_polyline        TEXT,
  distance_fare_xaf     NUMERIC(10,2),
  base_fare_xaf         NUMERIC(10,2),
  status                parcel_status DEFAULT 'pending',
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW()
);

-- Driver requests
CREATE TABLE IF NOT EXISTS public.driver_requests (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  driver_id  TEXT NOT NULL REFERENCES public.profiles(id),
  ride_id    TEXT REFERENCES public.rides(id),
  status     TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Bus trips
CREATE TABLE IF NOT EXISTS public.bus_trips (
  id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  agency_id     TEXT NOT NULL REFERENCES public.agency_profiles(id),
  origin        TEXT,
  destination   TEXT,
  departure_at  TIMESTAMPTZ,
  arrival_at    TIMESTAMPTZ,
  total_seats   INT,
  booked_seats  INT DEFAULT 0,
  pending_seats INT DEFAULT 0,
  price_xaf     NUMERIC(10,2),
  status        TEXT DEFAULT 'scheduled',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Bus bookings
CREATE TABLE IF NOT EXISTS public.bus_bookings (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  custom_uid TEXT UNIQUE,
  user_id    TEXT NOT NULL REFERENCES public.profiles(id),
  trip_id    TEXT NOT NULL REFERENCES public.bus_trips(id),
  agency_id  TEXT NOT NULL REFERENCES public.agency_profiles(id),
  seat_count INT DEFAULT 1,
  total_xaf  NUMERIC(10,2),
  status     booking_status DEFAULT 'pending',
  checked_in BOOLEAN DEFAULT FALSE,
  qr_code    TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Vendors (food)
CREATE TABLE IF NOT EXISTS public.vendors (
  id         TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  name       TEXT,
  type       TEXT,
  address    TEXT,
  city       TEXT,
  is_open    BOOLEAN DEFAULT TRUE,
  cover_url  TEXT,
  rating     NUMERIC(3,2),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Menu items
CREATE TABLE IF NOT EXISTS public.menu_items (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  vendor_id    TEXT NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  description  TEXT,
  price_xaf    NUMERIC(10,2),
  category     TEXT,
  image_url    TEXT,
  is_available BOOLEAN DEFAULT TRUE,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Food orders
CREATE TABLE IF NOT EXISTS public.food_orders (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  custom_uid TEXT UNIQUE,
  user_id    TEXT NOT NULL REFERENCES public.profiles(id),
  vendor_id  TEXT NOT NULL REFERENCES public.vendors(id),
  agent_id   TEXT REFERENCES public.profiles(id),
  items      JSONB NOT NULL,
  total_xaf  NUMERIC(10,2),
  status     booking_status DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Hotels
CREATE TABLE IF NOT EXISTS public.hotels (
  id          TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  name        TEXT,
  address     TEXT,
  city        TEXT,
  star_rating INT CHECK (star_rating BETWEEN 1 AND 5),
  cover_url   TEXT,
  is_active   BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Hotel rooms
CREATE TABLE IF NOT EXISTS public.hotel_rooms (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  hotel_id     TEXT NOT NULL REFERENCES public.hotels(id) ON DELETE CASCADE,
  name         TEXT,
  type         TEXT,
  price_xaf    NUMERIC(10,2) NOT NULL,
  capacity     INT,
  is_available BOOLEAN DEFAULT TRUE,
  images       TEXT[],
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Hotel bookings
CREATE TABLE IF NOT EXISTS public.hotel_bookings (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  custom_uid   TEXT UNIQUE,
  user_id      TEXT NOT NULL REFERENCES public.profiles(id),
  hotel_id     TEXT NOT NULL REFERENCES public.hotels(id),
  room_id      TEXT REFERENCES public.hotel_rooms(id),
  check_in     DATE,
  check_out    DATE,
  total_amount NUMERIC(10,2),
  status       booking_status DEFAULT 'pending',
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Service jobs (handyman / nanny / maid)
CREATE TABLE IF NOT EXISTS public.service_jobs (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  custom_uid   TEXT UNIQUE,
  service_type TEXT NOT NULL,
  user_id      TEXT NOT NULL REFERENCES public.profiles(id),
  provider_id  TEXT REFERENCES public.profiles(id),
  description  TEXT,
  address      TEXT,
  scheduled_at TIMESTAMPTZ,
  status       job_status DEFAULT 'open',
  price_xaf    NUMERIC(10,2),
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Generic orders & deliveries
CREATE TABLE IF NOT EXISTS public.orders (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  custom_uid   TEXT UNIQUE,
  customer_uid TEXT,
  driver_uid   TEXT,
  items        JSONB,
  total_xaf    NUMERIC(10,2),
  status       booking_status DEFAULT 'pending',
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.deliveries (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  custom_uid   TEXT UNIQUE,
  customer_uid TEXT,
  driver_uid   TEXT,
  origin       TEXT,
  destination  TEXT,
  status       parcel_status DEFAULT 'pending',
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ── 005: CONTENT & COMMS ─────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.destinations (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name        TEXT,
  description TEXT,
  image_url   TEXT,
  is_active   BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.aviators (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  data       JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.flights (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  data       JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.partners (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name       TEXT,
  logo_url   TEXT,
  website    TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.faqs (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  question   TEXT,
  answer     TEXT,
  category   TEXT,
  sort_order INT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.blog_posts (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title        TEXT,
  slug         TEXT UNIQUE,
  content      TEXT,
  image_url    TEXT,
  published    BOOLEAN DEFAULT FALSE,
  author_id    TEXT REFERENCES public.profiles(id),
  published_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.travel_deals (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title        TEXT,
  description  TEXT,
  discount_pct INT,
  expires_at   TIMESTAMPTZ,
  is_active    BOOLEAN DEFAULT TRUE,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.testimonials (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT REFERENCES public.profiles(id),
  content    TEXT,
  rating     INT,
  approved   BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id     TEXT REFERENCES public.profiles(id),
  entity_type TEXT,
  entity_id   TEXT,
  rating      INT,
  content     TEXT,
  approved    BOOLEAN DEFAULT FALSE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Chats (replaces /chats + /chats/{id}/messages)
CREATE TABLE IF NOT EXISTS public.chats (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  participants TEXT[] NOT NULL,
  entity_type  TEXT,
  entity_id    TEXT,
  last_message TEXT,
  last_msg_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  chat_id    TEXT NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  sender_id  TEXT NOT NULL REFERENCES public.profiles(id),
  text       TEXT,
  type       TEXT DEFAULT 'text',
  media_url  TEXT,
  read_by    TEXT[],
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Support tickets
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id     TEXT NOT NULL REFERENCES public.profiles(id),
  subject     TEXT,
  description TEXT,
  category    TEXT,
  status      ticket_status DEFAULT 'open',
  assigned_to TEXT REFERENCES public.profiles(id),
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ticket_replies (
  id        TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  ticket_id TEXT NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES public.profiles(id),
  content   TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Promo codes
CREATE TABLE IF NOT EXISTS public.promo_codes (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  code         TEXT UNIQUE NOT NULL,
  creator_id   TEXT REFERENCES public.profiles(id),
  discount_pct NUMERIC(5,2),
  discount_xaf NUMERIC(10,2),
  max_uses     INT,
  used_count   INT DEFAULT 0,
  expires_at   TIMESTAMPTZ,
  is_active    BOOLEAN DEFAULT TRUE,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.promo_usage (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  promo_id    TEXT NOT NULL REFERENCES public.promo_codes(id),
  user_id     TEXT NOT NULL REFERENCES public.profiles(id),
  entity_type TEXT,
  entity_id   TEXT,
  used_at     TIMESTAMPTZ DEFAULT NOW()
);

-- Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id      TEXT REFERENCES public.profiles(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  body         TEXT,
  channel      notification_channel DEFAULT 'system',
  data         JSONB,
  read         BOOLEAN DEFAULT FALSE,
  is_broadcast BOOLEAN DEFAULT FALSE,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.device_tokens (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token      TEXT NOT NULL,
  platform   TEXT DEFAULT 'android',
  provider   TEXT DEFAULT 'fcm',
  is_active  BOOLEAN DEFAULT TRUE,
  UNIQUE(user_id, token)
);

-- ── 006: AI & WHATSAPP ───────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.jarvis_users (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  phone      TEXT UNIQUE NOT NULL,
  name       TEXT,
  state      JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.jarvis_chat_logs (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  phone      TEXT NOT NULL,
  direction  TEXT NOT NULL,
  message    TEXT,
  intent     TEXT,
  data       JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.jarvis_logs (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  event_type TEXT NOT NULL,
  phone      TEXT,
  payload    JSONB,
  level      TEXT DEFAULT 'info',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.jarvis_metrics (
  bucket_date DATE PRIMARY KEY,
  counts      JSONB NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS public.whatsapp_bookings (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  phone      TEXT NOT NULL,
  type       TEXT,
  data       JSONB,
  status     TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.elyft_threads (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title      TEXT,
  model      TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.elyft_messages (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  thread_id  TEXT NOT NULL REFERENCES public.elyft_threads(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES public.profiles(id),
  role       TEXT NOT NULL,
  content    TEXT,
  tokens     INT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ai_templates (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name       TEXT,
  prompt     TEXT,
  is_active  BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  wa_id      TEXT,
  phone      TEXT,
  direction  TEXT,
  type       TEXT,
  content    JSONB,
  status     TEXT DEFAULT 'sent',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_templates (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name       TEXT UNIQUE NOT NULL,
  language   TEXT DEFAULT 'en',
  components JSONB,
  is_active  BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_contacts (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  phone      TEXT UNIQUE NOT NULL,
  name       TEXT,
  opted_in   BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.wa_dead_letter (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  payload    JSONB,
  error      TEXT,
  retries    INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── 007: CREATORS & AUDIT ────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.creator_stats (
  user_id       TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  clicks        INT DEFAULT 0,
  conversions   INT DEFAULT 0,
  earnings_xaf  NUMERIC(14,2) DEFAULT 0,
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.creator_leaderboard (
  user_id    TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  rank       INT,
  score      NUMERIC(14,2),
  period     TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.creator_milestones (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name         TEXT,
  description  TEXT,
  target_value INT,
  reward_xaf   NUMERIC(10,2),
  badge_url    TEXT
);

CREATE TABLE IF NOT EXISTS public.creator_progress (
  user_id            TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  milestones_reached TEXT[],
  updated_at         TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.creator_payouts (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT NOT NULL REFERENCES public.profiles(id),
  amount_xaf NUMERIC(14,2),
  status     payout_status DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.creator_requests (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT NOT NULL REFERENCES public.profiles(id),
  type       TEXT,
  amount_xaf NUMERIC(10,2),
  status     TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.creator_reward_catalog (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name        TEXT,
  description TEXT,
  cost_points INT,
  is_active   BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.creator_referrals (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  referrer_id TEXT NOT NULL REFERENCES public.profiles(id),
  referred_id TEXT REFERENCES public.profiles(id),
  code        TEXT,
  status      TEXT DEFAULT 'pending',
  bonus_xaf   NUMERIC(10,2),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Audit tables (safe — audit_logs already exists from init-db.sql)
CREATE TABLE IF NOT EXISTS public.audits (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  agency_id  TEXT REFERENCES public.agency_profiles(id),
  type       TEXT,
  data       JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.server_logs (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT REFERENCES public.profiles(id),
  level      TEXT DEFAULT 'info',
  message    TEXT,
  data       JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.dispatch_logs (
  id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  dispatcher_id TEXT REFERENCES public.profiles(id),
  entity_type   TEXT,
  entity_id     TEXT,
  action        TEXT,
  note          TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- System assets
CREATE TABLE IF NOT EXISTS public.system_assets (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  owner_id   TEXT REFERENCES public.profiles(id),
  name       TEXT,
  url        TEXT,
  type       TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Additional app settings seed (safe — ON CONFLICT DO NOTHING)
INSERT INTO public.app_settings(key, value, description) VALUES
  ('app_name','"Eatalyft"','App display name'),
  ('min_wallet_topup','500','Minimum wallet top-up'),
  ('roles_require_approval','["driver","handyman","nanny","maid","hotel","agent","agency_owner"]','Roles needing admin approval'),
  ('platform_fee_pct','10','Platform fee percentage'),
  ('maintenance_mode','false','Maintenance mode flag'),
  ('jarvis_enabled','true','Jarvis WhatsApp bot enabled')
ON CONFLICT (key) DO NOTHING;

-- ── 008: TRIGGERS & INDEXES ──────────────────────────────────

-- update_updated_at function already exists from init-db.sql

-- Apply triggers to new tables with updated_at
DO $$ DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'rides','parcels','bus_trips','bus_bookings',
    'food_orders','hotel_bookings','service_jobs',
    'support_tickets','payout_requests','ride_subscriptions',
    'orders','deliveries','elyft_threads','jarvis_users','creator_requests'
  ]) LOOP
    BEGIN
      EXECUTE format(
        'CREATE TRIGGER trg_%s_ts BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION update_updated_at()',
        t, t
      );
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_profiles_role        ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_status      ON public.profiles(status);
CREATE INDEX IF NOT EXISTS idx_profiles_firebase_uid ON public.profiles(firebase_uid);
CREATE INDEX IF NOT EXISTS idx_profiles_custom_uid  ON public.profiles(custom_uid);
CREATE INDEX IF NOT EXISTS idx_rides_user           ON public.rides(user_id);
CREATE INDEX IF NOT EXISTS idx_rides_driver         ON public.rides(driver_id);
CREATE INDEX IF NOT EXISTS idx_rides_status         ON public.rides(status);
CREATE INDEX IF NOT EXISTS idx_parcels_user         ON public.parcels(user_id);
CREATE INDEX IF NOT EXISTS idx_bus_bookings_user    ON public.bus_bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bus_bookings_trip    ON public.bus_bookings(trip_id);
CREATE INDEX IF NOT EXISTS idx_food_orders_user     ON public.food_orders(user_id);
CREATE INDEX IF NOT EXISTS idx_food_orders_vendor   ON public.food_orders(vendor_id);
CREATE INDEX IF NOT EXISTS idx_hotel_bookings_user  ON public.hotel_bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_hotel_bookings_hotel ON public.hotel_bookings(hotel_id);
CREATE INDEX IF NOT EXISTS idx_service_jobs_user    ON public.service_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_service_jobs_provider ON public.service_jobs(provider_id);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_wallet     ON public.wallet_transactions(wallet_id);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user       ON public.wallet_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_payout_user          ON public.payout_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user   ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_chat   ON public.chat_messages(chat_id);
CREATE INDEX IF NOT EXISTS idx_support_user         ON public.support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_creator_stats_user   ON public.creator_stats(user_id);
CREATE INDEX IF NOT EXISTS idx_jarvis_logs_phone    ON public.jarvis_logs(phone);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_phone ON public.whatsapp_messages(phone);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor     ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action    ON public.audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_promo_usage_user     ON public.promo_usage(user_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_vendor    ON public.menu_items(vendor_id);
CREATE INDEX IF NOT EXISTS idx_user_addresses_user  ON public.user_addresses(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_methods_user ON public.payment_methods(user_id);
CREATE INDEX IF NOT EXISTS idx_agency_stations_agency ON public.agency_stations(agency_id);
CREATE INDEX IF NOT EXISTS idx_fleet_assets_fleet   ON public.fleet_assets(fleet_id);
CREATE INDEX IF NOT EXISTS idx_driver_requests_driver ON public.driver_requests(driver_id);
CREATE INDEX IF NOT EXISTS idx_hotel_rooms_hotel    ON public.hotel_rooms(hotel_id);
