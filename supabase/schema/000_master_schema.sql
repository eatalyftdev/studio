==============================================================================
EataLyft - Supabase MASTER SCHEMA (single authoritative baseline)
==============================================================================
-- Built low-corruption guard: safe byte-true concatenation of every
-- FORWARD migration found on disk under supabase\migrations\ in
-- lexical (dependency) order. Reverse migrations are excluded by
-- filename (they are the historical undo path, not the baseline).
--
-- GUARANTEE (rule #1): no column is dropped, renamed, or retyped.
-- This file is a byte-true superset of the sources - each source
-- file appears verbatim. See supabase\schema\000_master_schema.sources.csv
-- for the exact source manifest used to build this file.
==============================================================================


------------------------------------------------------------------------------
-- SOURCE: 001_schema.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft Horizon — Supabase Migration 001: Core Schema
-- Firebase → Supabase cutover
-- Run: npx supabase db push
-- ============================================================

-- ── Enums ──────────────────────────────────────────────────
CREATE TYPE user_role AS ENUM (
  'customer','driver','agent','handyman','nanny','cleaner',
  'hotel','vendor','agency','creator','dispatch','accountant',
  'admin','superadmin'
);
CREATE TYPE account_status AS ENUM ('active','pending','suspended','incomplete');
CREATE TYPE tx_type AS ENUM ('credit','debit');
CREATE TYPE service_type AS ENUM ('ride','food','parcel','handyman','nanny','bus','hotel');

-- ── Core profiles (replaces /users/{uid}) ──────────────────
CREATE TABLE public.profiles (
  id               UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email            TEXT NOT NULL,
  role             user_role NOT NULL DEFAULT 'customer',
  display_name     TEXT,
  first_name       TEXT,
  last_name        TEXT,
  phone            TEXT,
  photo_url        TEXT,
  status           account_status NOT NULL DEFAULT 'pending',
  created_by_admin BOOLEAN DEFAULT FALSE,
  firebase_uid     TEXT UNIQUE,        -- Firebase UID for migration mapping
  public_id        TEXT UNIQUE,        -- human-readable short ID
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_profiles_role   ON public.profiles(role);
CREATE INDEX idx_profiles_status ON public.profiles(status);
CREATE INDEX idx_profiles_email  ON public.profiles(email);

-- ── Role-specific extension tables ─────────────────────────
CREATE TABLE public.driver_profiles (
  id              UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  vehicle_type    TEXT DEFAULT 'car',
  vehicle_model   TEXT,
  vehicle_plate   TEXT,
  license_number  TEXT,
  is_available    BOOLEAN DEFAULT TRUE,
  is_online       BOOLEAN DEFAULT FALSE,
  rating          NUMERIC(3,2) DEFAULT 5.0,
  total_trips     INT DEFAULT 0,
  is_verified     BOOLEAN DEFAULT FALSE,
  account_status  TEXT DEFAULT 'pending_approval'
);

CREATE TABLE public.agent_profiles (
  id               UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  vehicle_type     TEXT DEFAULT 'bike',
  vehicle_model    TEXT,
  vehicle_plate    TEXT,
  region           TEXT,
  city             TEXT,
  is_available     BOOLEAN DEFAULT TRUE,
  is_online        BOOLEAN DEFAULT FALSE,
  rating           NUMERIC(3,2) DEFAULT 5.0,
  total_deliveries INT DEFAULT 0,
  is_verified      BOOLEAN DEFAULT FALSE,
  account_status   TEXT DEFAULT 'pending_approval'
);

CREATE TABLE public.handyman_profiles (
  id             UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  specialty      TEXT,
  skills         TEXT[],
  rate_per_hour  NUMERIC(10,2) DEFAULT 0,
  address        TEXT,
  latitude       NUMERIC(10,6),
  longitude      NUMERIC(10,6),
  is_available   BOOLEAN DEFAULT TRUE,
  rating         NUMERIC(3,2) DEFAULT 0,
  total_jobs     INT DEFAULT 0,
  is_verified    BOOLEAN DEFAULT FALSE,
  account_status TEXT DEFAULT 'pending_approval'
);

CREATE TABLE public.nanny_profiles (
  id             UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_type   TEXT DEFAULT 'childcare',   -- 'childcare' | 'cleaning'
  experience_yrs INT DEFAULT 0,
  languages      TEXT[],
  rate_per_hour  NUMERIC(10,2) DEFAULT 0,
  address        TEXT,
  latitude       NUMERIC(10,6),
  longitude      NUMERIC(10,6),
  is_available   BOOLEAN DEFAULT TRUE,
  rating         NUMERIC(3,2) DEFAULT 0,
  total_jobs     INT DEFAULT 0,
  is_verified    BOOLEAN DEFAULT FALSE,
  account_status TEXT DEFAULT 'pending_approval'
);

CREATE TABLE public.hotel_profiles (
  id            UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_name TEXT,
  address       TEXT,
  city          TEXT,
  latitude      NUMERIC(10,6),
  longitude     NUMERIC(10,6),
  star_rating   INT CHECK (star_rating BETWEEN 1 AND 5),
  is_verified   BOOLEAN DEFAULT FALSE,
  status        TEXT DEFAULT 'active'
);

CREATE TABLE public.vendor_profiles (
  id          UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  shop_name   TEXT,
  category    TEXT,
  address     TEXT,
  city        TEXT,
  latitude    NUMERIC(10,6),
  longitude   NUMERIC(10,6),
  is_open     BOOLEAN DEFAULT TRUE,
  is_verified BOOLEAN DEFAULT FALSE,
  rating      NUMERIC(3,2) DEFAULT 0
);

-- ── Wallets (replaces /wallets/{uid}) ──────────────────────
CREATE TABLE public.wallets (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance    NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  points     NUMERIC(12,2) NOT NULL DEFAULT 0.00,   -- loyalty stars
  currency   TEXT NOT NULL DEFAULT 'XAF',
  status     TEXT NOT NULL DEFAULT 'active',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_wallets_user ON public.wallets(user_id);

-- ── Wallet transactions ─────────────────────────────────────
CREATE TABLE public.wallet_transactions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id   UUID NOT NULL REFERENCES public.wallets(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount      NUMERIC(12,2) NOT NULL,
  type        tx_type NOT NULL,
  description TEXT,
  reference   TEXT,
  service     TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_wallet_tx_wallet ON public.wallet_transactions(wallet_id);
CREATE INDEX idx_wallet_tx_user   ON public.wallet_transactions(user_id);

-- ── App settings (replaces all /system/settings/* Firestore docs) ──
-- key is the Firestore path flattened to underscore notation
-- e.g. system/settings/maintenance/main → maintenance_main
CREATE TABLE public.app_settings (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  description TEXT,
  updated_by  UUID REFERENCES public.profiles(id),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ── Role permissions (replaces custom Firebase custom claims) ──
CREATE TABLE public.role_permissions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role       user_role NOT NULL,
  permission TEXT NOT NULL,
  UNIQUE(role, permission)
);

-- ── Auth sessions log (optional — mirrors auth_sessions collection) ──
CREATE TABLE public.auth_sessions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_info  TEXT,
  ip_address   TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  expires_at   TIMESTAMPTZ,
  revoked_at   TIMESTAMPTZ
);

-- ── Audit logs (replaces /audit_logs collection) ────────────
CREATE TABLE public.audit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action      TEXT NOT NULL,
  actor_id    UUID REFERENCES public.profiles(id),
  target_id   TEXT,
  target_type TEXT,
  details     JSONB,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_audit_actor  ON public.audit_logs(actor_id);
CREATE INDEX idx_audit_action ON public.audit_logs(action);

-- ────────────────────────────────────────────────────────────
-- SEED: Role permissions
-- ────────────────────────────────────────────────────────────
INSERT INTO public.role_permissions (role, permission) VALUES
  -- Admin
  ('admin','create_user'),('admin','delete_user'),('admin','suspend_user'),
  ('admin','view_all_profiles'),('admin','edit_settings'),('admin','view_wallets'),
  ('admin','manage_commissions'),('admin','view_audit_logs'),('admin','send_campaigns'),
  -- Superadmin (all admin + extras)
  ('superadmin','create_user'),('superadmin','delete_user'),('superadmin','suspend_user'),
  ('superadmin','view_all_profiles'),('superadmin','edit_settings'),('superadmin','view_wallets'),
  ('superadmin','manage_admins'),('superadmin','manage_commissions'),
  ('superadmin','view_audit_logs'),('superadmin','send_campaigns'),('superadmin','danger_zone'),
  -- Partner roles
  ('driver','view_own_profile'),('driver','update_own_profile'),('driver','view_own_wallet'),
  ('agent','view_own_profile'),('agent','update_own_profile'),('agent','view_own_wallet'),
  ('handyman','view_own_profile'),('handyman','update_own_profile'),('handyman','view_own_wallet'),
  ('nanny','view_own_profile'),('nanny','update_own_profile'),('nanny','view_own_wallet'),
  ('cleaner','view_own_profile'),('cleaner','update_own_profile'),('cleaner','view_own_wallet'),
  ('hotel','view_own_profile'),('hotel','update_own_profile'),('hotel','view_own_wallet'),
  ('vendor','view_own_profile'),('vendor','update_own_profile'),('vendor','view_own_wallet'),
  ('creator','view_own_profile'),('creator','update_own_profile'),('creator','view_own_wallet'),
  -- Customer
  ('customer','view_own_profile'),('customer','update_own_profile'),('customer','view_own_wallet'),
  ('customer','place_orders'),('customer','track_orders'),('customer','view_history');

-- ────────────────────────────────────────────────────────────
-- SEED: App settings
-- All config previously scattered across Firestore /system/settings/*
-- ────────────────────────────────────────────────────────────
INSERT INTO public.app_settings (key, value, description) VALUES

  -- ── Branding / Frontend ─────────────────────────────────
  ('frontend_app_name',       '"EataLyft"',          'App display name'),
  ('frontend_support_email',  '"support@eatalyft.cm"','Support contact email'),
  ('frontend_currency',       '"XAF"',               'Default currency code'),
  ('frontend_country_code',   '"+237"',              'Default country dial code'),
  ('frontend_app_version',    '"2.0.4"',             'Current app version string'),

  -- ── Maintenance ──────────────────────────────────────────
  ('maintenance_enabled', 'false',                                                  'Put platform in maintenance mode'),
  ('maintenance_message', '"Platform undergoing scheduled maintenance. Back shortly."','Maintenance banner message'),

  -- ── Launch countdown ─────────────────────────────────────
  ('launch_enabled',  'false',                     'Show launch countdown page'),
  ('launch_title',    '"EataLyft is Launching"',   'Countdown page headline'),
  ('launch_subtitle', '"Get ready for the future of mobility in Cameroon."','Countdown page sub-headline'),

  -- ── Tax ──────────────────────────────────────────────────
  ('tax_enabled', 'false', 'Apply VAT/tax to order totals'),
  ('tax_rate',    '19.25', 'Tax percentage (Cameroon VAT)'),

  -- ── Finance ──────────────────────────────────────────────
  ('finance_payout_fee_percent', '2.5',  'Fee charged on each payout request (%)'),
  ('finance_min_payout_amount',  '1000', 'Minimum payout request in XAF'),

  -- ── Wallet / Loyalty ─────────────────────────────────────
  ('wallet_min_topup',      '500',     'Minimum wallet top-up amount (XAF)'),
  ('loyalty_points_name',   '"Stars"', 'Display name for loyalty points'),
  ('loyalty_accrual_rate',  '1',       'Stars earned per 100 XAF spent'),
  ('loyalty_redemption_rate','100',    'Stars required to redeem 1 XAF'),
  ('loyalty_min_redemption','100',     'Minimum stars to trigger a redemption'),
  ('referral_bonus',        '250',     'Wallet credit for successful referral (XAF)'),

  -- ── Commission rates (replaces system/settings/commissions/rates) ──
  ('commission_ride',     '{"percentage":25,"fixedFee":0,"active":true}',  'Ride-hailing commission split'),
  ('commission_food',     '{"percentage":25,"fixedFee":0,"active":true}',  'Food delivery commission split'),
  ('commission_parcel',   '{"percentage":25,"fixedFee":0,"active":true}',  'Parcel delivery commission split'),
  ('commission_handyman', '{"percentage":5,"fixedFee":0,"active":true}',   'Handyman commission split'),
  ('commission_nanny',    '{"percentage":5,"fixedFee":0,"active":true}',   'Nanny/care commission split'),
  ('commission_bus',      '{"percentage":0,"fixedFee":0,"active":false}',  'Bus ticket commission split'),
  ('commission_hotel',    '{"percentage":0,"fixedFee":0,"active":false}',  'Hotel booking commission split'),

  -- ── Ride tiers (replaces system/settings/rides/config) ───
  ('rides_tiers', '[
    {"id":"lyftgo","name":"LyftGo","baseFare":1000,"baseKm":3,"perKmCost":200,"perMinCost":15,"minFare":600},
    {"id":"premium","name":"LyftGo Premium","baseFare":2500,"baseKm":2,"perKmCost":500,"perMinCost":50,"minFare":1500}
  ]', 'Ride fare tier configuration'),

  -- ── Parcel pricing (replaces system/settings/parcels/*) ──
  ('parcels_base_fare',     '500',  'Parcel base fare (XAF)'),
  ('parcels_per_km_rate',   '100',  'Parcel per-km rate (XAF)'),
  ('parcels_min_fare',      '500',  'Parcel minimum fare (XAF)'),
  ('parcels_max_weight_kg', '50',   'Max parcel weight (kg)'),

  -- ── Proximity / dispatch settings ────────────────────────
  ('proximity_search_radius_km',   '5',    'Driver/agent search radius (km)'),
  ('proximity_max_candidates',     '10',   'Max partner candidates to notify'),
  ('proximity_job_timeout_seconds','90',   'Seconds before a job offer expires'),
  ('proximity_auto_assign',        'false','Auto-assign nearest partner without offer'),

  -- ── Roles requiring admin approval after self-signup ─────
  ('roles_require_approval', '["driver","agent","handyman","nanny","cleaner","hotel"]',
    'Roles with status=pending after self-registration'),

  -- ── Feature flags (replaces system/settings/features collection) ──
  ('feature_food_delivery',    'true',  'Enable food ordering vertical'),
  ('feature_ride_hailing',     'true',  'Enable ride-hailing vertical'),
  ('feature_parcel_delivery',  'true',  'Enable parcel delivery vertical'),
  ('feature_bus_booking',      'true',  'Enable inter-city bus booking'),
  ('feature_hotel_booking',    'true',  'Enable hotel booking vertical'),
  ('feature_handyman',         'true',  'Enable FixHub handyman vertical'),
  ('feature_nanny',            'true',  'Enable LyftCare nanny vertical'),
  ('feature_cleaner',          'true',  'Enable cleaning service vertical'),
  ('feature_loyalty_program',  'true',  'Enable Stars loyalty program'),
  ('feature_referral_program', 'true',  'Enable referral bonus system'),
  ('feature_whatsapp_notify',  'true',  'Send WhatsApp order notifications'),
  ('feature_email_notify',     'true',  'Send transactional emails'),
  ('feature_push_notify',      'true',  'Send FCM push notifications'),

  -- ── Third-party / integration keys (public-safe metadata only) ──
  ('integrations_meta', '{
    "mailgun_domain":"mg.eatalyft.cm",
    "whatsapp_provider":"meta_cloud_api",
    "maps_provider":"google",
    "storage_provider":"aws_s3",
    "payment_gateway":"mesomb"
  }', 'Public integration metadata (no secrets)');

-- ────────────────────────────────────────────────────────────
-- Auto-updated timestamps trigger
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;

CREATE TRIGGER trg_profiles_ts
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_wallets_ts
  BEFORE UPDATE ON public.wallets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_settings_ts
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ────────────────────────────────────────────────────────────
-- Auto-create profile + wallet on new auth.users row
-- (mirrors Firebase signup batch that wrote /users + /wallets)
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_role    user_role;
  v_status  account_status;
  v_fn      TEXT;
  v_ln      TEXT;
BEGIN
  v_role   := COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'customer');
  v_status := CASE
    WHEN (NEW.raw_user_meta_data->>'created_by_admin')::boolean = TRUE THEN 'active'::account_status
    WHEN v_role IN ('driver','agent','handyman','nanny','cleaner','hotel') THEN 'pending'::account_status
    ELSE 'active'::account_status
  END;
  v_fn := COALESCE(NEW.raw_user_meta_data->>'first_name', split_part(NEW.raw_user_meta_data->>'display_name',' ',1), '');
  v_ln := COALESCE(NEW.raw_user_meta_data->>'last_name',  '', '');

  INSERT INTO public.profiles(id, email, role, display_name, first_name, last_name, phone, photo_url, status, created_by_admin, firebase_uid)
  VALUES (
    NEW.id,
    NEW.email,
    v_role,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.email),
    v_fn, v_ln,
    NEW.raw_user_meta_data->>'phone',
    NEW.raw_user_meta_data->>'photo_url',
    v_status,
    COALESCE((NEW.raw_user_meta_data->>'created_by_admin')::boolean, FALSE),
    NEW.raw_user_meta_data->>'firebase_uid'
  ) ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.wallets(user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();


------------------------------------------------------------------------------
-- SOURCE: 002_rls.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft Horizon — Supabase Migration 002: Row Level Security
-- ============================================================

-- ── Enable RLS on every table ──────────────────────────────
ALTER TABLE public.profiles             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_profiles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handyman_profiles    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nanny_profiles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hotel_profiles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_sessions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs           ENABLE ROW LEVEL SECURITY;

-- ────────────────────────────────────────────────────────────
-- Helper functions (SECURITY DEFINER avoids recursive RLS)
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS user_role LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin','superadmin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'superadmin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_finance_role()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin','superadmin','accountant')
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(p TEXT)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.role_permissions rp
    JOIN public.profiles pr ON pr.role = rp.role
    WHERE pr.id = auth.uid() AND rp.permission = p
  );
$$;

-- ────────────────────────────────────────────────────────────
-- profiles
-- ────────────────────────────────────────────────────────────
-- Users can read and update their own row; admins see all.
CREATE POLICY "profiles: own read"
  ON public.profiles FOR SELECT
  USING (id = auth.uid() OR is_admin());

CREATE POLICY "profiles: own update"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid() OR is_admin())
  WITH CHECK (
    -- Regular users cannot promote their own role or change status.
    -- Only admins may change role/status.
    (id = auth.uid() AND is_admin()) OR
    (id = auth.uid() AND
      (role = (SELECT role FROM public.profiles WHERE id = auth.uid())) AND
      (status = (SELECT status FROM public.profiles WHERE id = auth.uid()))
    )
  );

-- New profiles are created via handle_new_user trigger or Edge Function — no direct client insert.
CREATE POLICY "profiles: admin insert"
  ON public.profiles FOR INSERT
  WITH CHECK (is_admin());

-- Only superadmin may hard-delete profiles.
CREATE POLICY "profiles: superadmin delete"
  ON public.profiles FOR DELETE
  USING (is_superadmin());

-- ────────────────────────────────────────────────────────────
-- Role-specific extension tables
-- Same pattern: own row or admin.
-- ────────────────────────────────────────────────────────────
DO $$ DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'driver_profiles','agent_profiles','handyman_profiles',
    'nanny_profiles','hotel_profiles','vendor_profiles'
  ]) LOOP
    EXECUTE format(
      'CREATE POLICY "own or admin: select" ON public.%I FOR SELECT USING (id = auth.uid() OR is_admin());
       CREATE POLICY "own or admin: insert" ON public.%I FOR INSERT WITH CHECK (id = auth.uid() OR is_admin());
       CREATE POLICY "own or admin: update" ON public.%I FOR UPDATE USING (id = auth.uid() OR is_admin());
       CREATE POLICY "admin delete"         ON public.%I FOR DELETE USING (is_admin());',
      t, t, t, t
    );
  END LOOP;
END $$;

-- ────────────────────────────────────────────────────────────
-- wallets
-- Read: owner or finance role.
-- Write: admin / Edge Function (service role) only — never direct client writes for balance.
-- ────────────────────────────────────────────────────────────
CREATE POLICY "wallets: own read"
  ON public.wallets FOR SELECT
  USING (user_id = auth.uid() OR is_finance_role());

-- Balance updates must go through the wallet-operation Edge Function (service role).
-- Admins can patch non-balance fields directly (status, currency).
CREATE POLICY "wallets: admin update"
  ON public.wallets FOR UPDATE
  USING (is_admin());

-- Wallet rows are created by handle_new_user trigger; no direct client inserts.
CREATE POLICY "wallets: admin insert"
  ON public.wallets FOR INSERT
  WITH CHECK (is_admin());

-- ────────────────────────────────────────────────────────────
-- wallet_transactions
-- ────────────────────────────────────────────────────────────
CREATE POLICY "wallet_tx: own read"
  ON public.wallet_transactions FOR SELECT
  USING (
    user_id = auth.uid() OR is_finance_role()
  );

-- Transactions are written exclusively by wallet-operation Edge Function (service role).
-- Block all direct client writes.
CREATE POLICY "wallet_tx: service insert"
  ON public.wallet_transactions FOR INSERT
  WITH CHECK (is_admin());

-- Transactions are immutable — no updates or deletes by clients.
CREATE POLICY "wallet_tx: no update"
  ON public.wallet_transactions FOR UPDATE
  USING (FALSE);

CREATE POLICY "wallet_tx: superadmin delete"
  ON public.wallet_transactions FOR DELETE
  USING (is_superadmin());

-- ────────────────────────────────────────────────────────────
-- app_settings
-- Any authenticated user can read settings (needed for feature flags at boot).
-- Only admins can write.
-- ────────────────────────────────────────────────────────────
CREATE POLICY "settings: authenticated read"
  ON public.app_settings FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "settings: admin write"
  ON public.app_settings FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- ────────────────────────────────────────────────────────────
-- role_permissions
-- Read-only for all authenticated users (needed client-side for UI guard).
-- Write only via migrations or superadmin.
-- ────────────────────────────────────────────────────────────
CREATE POLICY "role_permissions: authenticated read"
  ON public.role_permissions FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "role_permissions: superadmin write"
  ON public.role_permissions FOR ALL
  USING (is_superadmin());

-- ────────────────────────────────────────────────────────────
-- auth_sessions
-- ────────────────────────────────────────────────────────────
CREATE POLICY "sessions: own read"
  ON public.auth_sessions FOR SELECT
  USING (user_id = auth.uid() OR is_admin());

CREATE POLICY "sessions: own insert"
  ON public.auth_sessions FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "sessions: own delete"
  ON public.auth_sessions FOR DELETE
  USING (user_id = auth.uid() OR is_admin());

-- ────────────────────────────────────────────────────────────
-- audit_logs
-- Only admins can read. Written exclusively by Edge Functions (service role) and triggers.
-- ────────────────────────────────────────────────────────────
CREATE POLICY "audit: admin read"
  ON public.audit_logs FOR SELECT
  USING (is_admin());

CREATE POLICY "audit: service insert"
  ON public.audit_logs FOR INSERT
  WITH CHECK (is_admin());

-- Audit logs are immutable.
CREATE POLICY "audit: no update or delete"
  ON public.audit_logs FOR UPDATE
  USING (FALSE);


------------------------------------------------------------------------------
-- SOURCE: 003_wallet_rpc.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft Horizon — Supabase Migration 003: Wallet RPC
-- Atomic, race-condition-safe balance operations.
-- Called exclusively by the wallet-operation Edge Function
-- which runs with the service-role key (bypasses RLS).
-- ============================================================

CREATE OR REPLACE FUNCTION public.update_wallet_balance(
  p_user_id    UUID,
  p_amount     NUMERIC,
  p_type       TEXT,           -- 'credit' | 'debit'
  p_description TEXT,
  p_reference  TEXT DEFAULT NULL,
  p_service    TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_wallet_id UUID;
  v_balance   NUMERIC;
  v_points    NUMERIC;
BEGIN
  -- Lock the wallet row to prevent concurrent race conditions
  SELECT id, balance, points
    INTO v_wallet_id, v_balance, v_points
    FROM public.wallets
   WHERE user_id = p_user_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Wallet not found for user %', p_user_id;
  END IF;

  -- Guard: reject debits that would overdraw the wallet
  IF p_type = 'debit' AND v_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient balance: have %, need %', v_balance, p_amount;
  END IF;

  -- Apply the balance delta
  UPDATE public.wallets
     SET balance = balance + CASE WHEN p_type = 'credit' THEN p_amount ELSE -p_amount END
   WHERE id = v_wallet_id
  RETURNING balance INTO v_balance;

  -- Record the transaction
  INSERT INTO public.wallet_transactions(wallet_id, user_id, amount, type, description, reference, service)
  VALUES (v_wallet_id, p_user_id, p_amount, p_type::tx_type, p_description, p_reference, p_service);

  RETURN jsonb_build_object(
    'success',     true,
    'new_balance', v_balance,
    'wallet_id',   v_wallet_id
  );
END;
$$;

-- ── Points / Stars operations (separate from XAF balance) ──

CREATE OR REPLACE FUNCTION public.credit_points(
  p_user_id UUID,
  p_points  NUMERIC,
  p_reason  TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_new_points NUMERIC;
BEGIN
  UPDATE public.wallets
     SET points = points + p_points
   WHERE user_id = p_user_id
  RETURNING points INTO v_new_points;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Wallet not found for user %', p_user_id;
  END IF;

  RETURN jsonb_build_object('success', true, 'new_points', v_new_points);
END;
$$;

CREATE OR REPLACE FUNCTION public.redeem_points(
  p_user_id       UUID,
  p_points        NUMERIC,
  p_xaf_per_point NUMERIC DEFAULT 0.01  -- 100 stars = 1 XAF by default
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_wallet_id   UUID;
  v_points      NUMERIC;
  v_credit_xaf  NUMERIC;
  v_new_points  NUMERIC;
  v_new_balance NUMERIC;
BEGIN
  SELECT id, points INTO v_wallet_id, v_points
    FROM public.wallets WHERE user_id = p_user_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Wallet not found'; END IF;
  IF v_points < p_points THEN RAISE EXCEPTION 'Insufficient stars: have %, need %', v_points, p_points; END IF;

  v_credit_xaf := FLOOR(p_points * p_xaf_per_point);
  IF v_credit_xaf <= 0 THEN RAISE EXCEPTION 'Stars amount too small to redeem'; END IF;

  UPDATE public.wallets
     SET points  = points  - p_points,
         balance = balance + v_credit_xaf
   WHERE id = v_wallet_id
  RETURNING points, balance INTO v_new_points, v_new_balance;

  INSERT INTO public.wallet_transactions(wallet_id, user_id, amount, type, description, service)
  VALUES (v_wallet_id, p_user_id, v_credit_xaf, 'credit', format('Redeemed %s Stars for %s XAF', p_points, v_credit_xaf), 'loyalty');

  RETURN jsonb_build_object(
    'success',      true,
    'points_used',  p_points,
    'xaf_credited', v_credit_xaf,
    'new_points',   v_new_points,
    'new_balance',  v_new_balance
  );
END;
$$;

-- ── Admin wallet adjustment (mirrors adminAdjustWalletAction) ──
CREATE OR REPLACE FUNCTION public.admin_adjust_wallet(
  p_admin_id  UUID,
  p_user_id   UUID,
  p_balance   NUMERIC DEFAULT NULL,
  p_points    NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_admin_id AND role IN ('admin','superadmin')) THEN
    RAISE EXCEPTION 'Caller is not an admin';
  END IF;

  UPDATE public.wallets
     SET balance = COALESCE(p_balance, balance),
         points  = COALESCE(p_points, points)
   WHERE user_id = p_user_id;

  IF NOT FOUND THEN RAISE EXCEPTION 'Wallet not found for user %', p_user_id; END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;


------------------------------------------------------------------------------
-- SOURCE: 004_maid_profiles_bookings.sql (byte-true)
------------------------------------------------------------------------------

-- Migration tool: maid extension + bookings + generic migrated table helper (optional DDL)

CREATE TABLE IF NOT EXISTS public.maid_profiles (
  id             UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_type   TEXT DEFAULT 'cleaning',
  experience_yrs INT DEFAULT 0,
  languages      TEXT[],
  rate_per_hour  NUMERIC(10,2) DEFAULT 0,
  address        TEXT,
  latitude       NUMERIC(10,6),
  longitude      NUMERIC(10,6),
  is_available   BOOLEAN DEFAULT TRUE,
  rating         NUMERIC(3,2) DEFAULT 0,
  total_jobs     INT DEFAULT 0,
  is_verified    BOOLEAN DEFAULT FALSE,
  account_status TEXT DEFAULT 'pending_approval'
);

ALTER TABLE public.maid_profiles ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE t TEXT := 'maid_profiles'; BEGIN
  EXECUTE format(
    'CREATE POLICY "own or admin: select" ON public.%I FOR SELECT USING (id = auth.uid() OR is_admin());
     CREATE POLICY "own or admin: insert" ON public.%I FOR INSERT WITH CHECK (id = auth.uid() OR is_admin());
     CREATE POLICY "own or admin: update" ON public.%I FOR UPDATE USING (id = auth.uid() OR is_admin());
     CREATE POLICY "admin delete"         ON public.%I FOR DELETE USING (is_admin());',
    t, t, t, t
  );
END $$;

CREATE TABLE IF NOT EXISTS public.bookings (
  id          TEXT PRIMARY KEY,
  user_id     UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  data        JSONB NOT NULL DEFAULT '{}',
  migrated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON public.bookings(user_id);

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "bookings: owner or admin select"
  ON public.bookings FOR SELECT
  USING (user_id IS NULL OR user_id = auth.uid() OR is_admin());

CREATE POLICY "bookings: admin insert"
  ON public.bookings FOR INSERT
  WITH CHECK (is_admin());

CREATE POLICY "bookings: admin update"
  ON public.bookings FOR UPDATE
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY "bookings: admin delete"
  ON public.bookings FOR DELETE
  USING (is_admin());


------------------------------------------------------------------------------
-- SOURCE: 009_must_change_password.sql (byte-true)
------------------------------------------------------------------------------

-- Migration 009: Add must_change_password and last_seen_at to profiles
-- Safe to run multiple times (IF NOT EXISTS guards)

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

-- Ensure the default is explicitly FALSE so all existing and self-registered
-- users (driver, agent, handyman, nanny, maid, hotel, customer) are never
-- shown the forced change-password screen.
ALTER TABLE public.profiles
  ALTER COLUMN must_change_password SET DEFAULT FALSE;

COMMENT ON COLUMN public.profiles.must_change_password IS
  'When TRUE the user is forced to /admin/change-password before accessing any dashboard. Only set by admin seed or admin-created accounts.';

COMMENT ON COLUMN public.profiles.last_seen_at IS
  'Timestamp of the user''s last authenticated session — updated on login.';


------------------------------------------------------------------------------
-- SOURCE: 20260605_auth_jwt_role_hook.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft — Custom JWT Access Token Hook
-- Migration: 20260605_auth_jwt_role_hook
--
-- Run this in Supabase SQL Editor (project: mwrqparialiqdfgxiave)
-- Then register the hook in:
--   Dashboard → Authentication → Hooks → Custom Access Token
--   Schema: public  |  Function: custom_access_token_hook
-- ============================================================

-- ─────────────────────────────────────────────────────────────
-- STEP 1A: Hook function — injects role/status into every JWT
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  claims         jsonb;
  user_profile   record;
BEGIN
  SELECT role, status, must_change_password
  INTO   user_profile
  FROM   public.profiles
  WHERE  id = (event->>'user_id')::uuid;

  claims := event->'claims';

  IF user_profile IS NOT NULL THEN
    claims := jsonb_set(
      claims,
      '{app_metadata}',
      COALESCE(claims->'app_metadata', '{}') ||
      jsonb_build_object(
        'role',                  user_profile.role,
        'status',                user_profile.status,
        'must_change_password',  COALESCE(user_profile.must_change_password, false)
      )
    );
  END IF;

  RETURN jsonb_set(event, '{claims}', claims);
END;
$$;

GRANT EXECUTE ON FUNCTION public.custom_access_token_hook TO supabase_auth_admin;
REVOKE EXECUTE ON FUNCTION public.custom_access_token_hook FROM PUBLIC, anon, authenticated;


-- ─────────────────────────────────────────────────────────────
-- STEP 1B: Backfill raw_app_meta_data for all 21 existing users
-- ─────────────────────────────────────────────────────────────
UPDATE auth.users u
SET raw_app_meta_data =
  COALESCE(u.raw_app_meta_data, '{}') ||
  jsonb_build_object(
    'role',                 p.role,
    'status',               p.status,
    'must_change_password', COALESCE(p.must_change_password, false)
  )
FROM public.profiles p
WHERE p.id = u.id;


-- ─────────────────────────────────────────────────────────────
-- STEP 1C: Trigger — auto-sync when admin changes role/status
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sync_user_role_to_auth()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (OLD.role IS DISTINCT FROM NEW.role)
  OR (OLD.status IS DISTINCT FROM NEW.status)
  OR (OLD.must_change_password IS DISTINCT FROM NEW.must_change_password)
  THEN
    UPDATE auth.users
    SET raw_app_meta_data =
      COALESCE(raw_app_meta_data, '{}') ||
      jsonb_build_object(
        'role',                 NEW.role,
        'status',               NEW.status,
        'must_change_password', COALESCE(NEW.must_change_password, false)
      )
    WHERE id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_role_to_auth ON public.profiles;

CREATE TRIGGER trg_sync_role_to_auth
  AFTER UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_user_role_to_auth();


------------------------------------------------------------------------------
-- SOURCE: 20260607_geo_functions.sql (byte-true)
------------------------------------------------------------------------------

-- EataLyft Geo Services — PostGIS Database Functions
-- Nearest-actor queries, location updates, and atomic assignments

-- ─────────────────────────────────────────────────────────────────────────────
-- FIND NEAREST AVAILABLE DRIVER (for rides)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.find_nearest_driver(
  customer_lat     double precision,
  customer_lng     double precision,
  vehicle_type     text DEFAULT 'car',
  search_radius_km numeric DEFAULT 10
)
RETURNS TABLE (
  user_id         uuid,
  distance_meters double precision,
  latitude        double precision,
  longitude       double precision,
  heading         numeric,
  speed_kmh       numeric,
  vehicle_type    text,
  last_seen_at    timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT
    ll.user_id,
    ST_Distance(
      ll.location,
      ST_SetSRID(ST_MakePoint(customer_lng, customer_lat), 4326)::geography
    )                                           AS distance_meters,
    ST_Y(ll.location::geometry)                 AS latitude,
    ST_X(ll.location::geometry)                 AS longitude,
    ll.heading,
    ll.speed_kmh,
    ll.vehicle_type,
    ll.last_seen_at
  FROM public.live_locations ll
  WHERE ll.role = 'driver'
    AND ll.is_online = true
    AND ll.is_available = true
    AND (find_nearest_driver.vehicle_type IS NULL
         OR ll.vehicle_type = find_nearest_driver.vehicle_type)
    AND ST_DWithin(
      ll.location,
      ST_SetSRID(ST_MakePoint(customer_lng, customer_lat), 4326)::geography,
      search_radius_km * 1000
    )
    AND ll.last_seen_at > NOW() - INTERVAL '3 minutes'
  ORDER BY distance_meters ASC
  LIMIT 10;
$$;

GRANT EXECUTE ON FUNCTION public.find_nearest_driver TO authenticated, anon;


-- ─────────────────────────────────────────────────────────────────────────────
-- FIND NEAREST DELIVERY AGENT (food / parcel)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.find_nearest_delivery_agent(
  delivery_lat     double precision,
  delivery_lng     double precision,
  search_radius_km numeric DEFAULT 8
)
RETURNS TABLE (
  user_id         uuid,
  distance_meters double precision,
  latitude        double precision,
  longitude       double precision,
  last_seen_at    timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT
    ll.user_id,
    ST_Distance(
      ll.location,
      ST_SetSRID(ST_MakePoint(delivery_lng, delivery_lat), 4326)::geography
    ) AS distance_meters,
    ST_Y(ll.location::geometry) AS latitude,
    ST_X(ll.location::geometry) AS longitude,
    ll.last_seen_at
  FROM public.live_locations ll
  WHERE ll.role = 'delivery_agent'
    AND ll.is_online = true
    AND ll.is_available = true
    AND ST_DWithin(
      ll.location,
      ST_SetSRID(ST_MakePoint(delivery_lng, delivery_lat), 4326)::geography,
      search_radius_km * 1000
    )
    AND ll.last_seen_at > NOW() - INTERVAL '3 minutes'
  ORDER BY distance_meters ASC
  LIMIT 5;
$$;

GRANT EXECUTE ON FUNCTION public.find_nearest_delivery_agent TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- FIND NEAREST AGENT (for parcel zone assignment)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.find_nearest_agent(
  pickup_lat       double precision,
  pickup_lng       double precision,
  search_radius_km numeric DEFAULT 15
)
RETURNS TABLE (
  user_id         uuid,
  distance_meters double precision,
  latitude        double precision,
  longitude       double precision
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT
    ll.user_id,
    ST_Distance(
      ll.location,
      ST_SetSRID(ST_MakePoint(pickup_lng, pickup_lat), 4326)::geography
    ) AS distance_meters,
    ST_Y(ll.location::geometry) AS latitude,
    ST_X(ll.location::geometry) AS longitude
  FROM public.live_locations ll
  WHERE ll.role = 'agent'
    AND ll.is_online = true
    AND ll.is_available = true
    AND ST_DWithin(
      ll.location,
      ST_SetSRID(ST_MakePoint(pickup_lng, pickup_lat), 4326)::geography,
      search_radius_km * 1000
    )
    AND ll.last_seen_at > NOW() - INTERVAL '5 minutes'
  ORDER BY distance_meters ASC
  LIMIT 5;
$$;

GRANT EXECUTE ON FUNCTION public.find_nearest_agent TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- UPDATE MY LOCATION (called from mobile app every 5–10 s)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_my_location(
  lat       double precision,
  lng       double precision,
  heading   numeric DEFAULT NULL,
  speed_kmh numeric DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  INSERT INTO public.live_locations (
    user_id, role, location, heading, speed_kmh, last_seen_at
  )
  SELECT
    auth.uid(),
    COALESCE(
      (SELECT raw_app_meta_data->>'role'
         FROM auth.users WHERE id = auth.uid()),
      'driver'
    ),
    ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography,
    update_my_location.heading,
    update_my_location.speed_kmh,
    NOW()
  ON CONFLICT (user_id) DO UPDATE SET
    location     = ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography,
    heading      = update_my_location.heading,
    speed_kmh    = update_my_location.speed_kmh,
    last_seen_at = NOW();
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_my_location TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- ASSIGN RIDE TO DRIVER (atomic — prevents double-assignment)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.assign_ride_to_driver(
  ride_id   uuid,
  driver_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_count integer;
BEGIN
  UPDATE public.rides r
  SET
    driver_id   = assign_ride_to_driver.driver_id,
    status      = 'accepted',
    accepted_at = NOW(),
    updated_at  = NOW()
  WHERE r.id = ride_id
    AND r.status = 'searching'
    AND r.driver_id IS NULL;

  GET DIAGNOSTICS updated_count = ROW_COUNT;

  IF updated_count = 0 THEN
    RETURN false;
  END IF;

  UPDATE public.live_locations
  SET is_available = false
  WHERE user_id = assign_ride_to_driver.driver_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.assign_ride_to_driver TO authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- ASSIGN FOOD ORDER TO DELIVERY AGENT (atomic)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.assign_food_order(
  order_id          uuid,
  delivery_agent_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_count integer;
BEGIN
  UPDATE public.food_orders
  SET
    delivery_agent_id = assign_food_order.delivery_agent_id,
    status            = 'picked_up',
    updated_at        = NOW()
  WHERE id = order_id
    AND status = 'ready_for_pickup'
    AND delivery_agent_id IS NULL;

  GET DIAGNOSTICS updated_count = ROW_COUNT;

  IF updated_count = 0 THEN
    RETURN false;
  END IF;

  UPDATE public.live_locations
  SET is_available = false
  WHERE user_id = assign_food_order.delivery_agent_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.assign_food_order TO authenticated;


------------------------------------------------------------------------------
-- SOURCE: 20260607_geo_services.sql (byte-true)
------------------------------------------------------------------------------

-- EataLyft Geo Services Migration
-- Tables: live_locations, rides, food_orders, parcels, payments, agent_zones

-- Enable PostGIS for geolocation
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS postgis_topology;

-- ─────────────────────────────────────────────────────────────────────────────
-- DRIVER / AGENT LIVE LOCATION TABLE
-- Single table for all moving actors
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.live_locations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role            text NOT NULL CHECK (role IN (
                    'driver', 'delivery_agent', 'dispatch', 'agent'
                  )),
  location        geography(POINT, 4326) NOT NULL,
  heading         numeric(5,2),
  speed_kmh       numeric(6,2),
  is_online       boolean DEFAULT true,
  is_available    boolean DEFAULT true,
  vehicle_type    text,
  last_seen_at    timestamptz DEFAULT NOW(),
  created_at      timestamptz DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_live_locations_geography
  ON public.live_locations USING GIST(location);

CREATE INDEX IF NOT EXISTS idx_live_locations_available
  ON public.live_locations(is_online, is_available, role);

-- ─────────────────────────────────────────────────────────────────────────────
-- RIDES TABLE
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.rides (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id         uuid NOT NULL REFERENCES auth.users(id),
  driver_id           uuid REFERENCES auth.users(id),

  pickup_location     geography(POINT, 4326) NOT NULL,
  pickup_address      text NOT NULL,
  dropoff_location    geography(POINT, 4326) NOT NULL,
  dropoff_address     text NOT NULL,

  status              text NOT NULL DEFAULT 'searching'
                      CHECK (status IN (
                        'searching','accepted','en_route_pickup',
                        'arrived_pickup','in_progress','completed',
                        'cancelled'
                      )),
  vehicle_type        text DEFAULT 'car',

  distance_km         numeric(8,2),
  duration_minutes    integer,
  fare_xaf            numeric(12,2),

  requested_at        timestamptz DEFAULT NOW(),
  accepted_at         timestamptz,
  picked_up_at        timestamptz,
  completed_at        timestamptz,
  cancelled_at        timestamptz,
  cancel_reason       text,

  payment_status      text DEFAULT 'pending'
                      CHECK (payment_status IN (
                        'pending','paid','failed','refunded'
                      )),
  payment_ref         text,

  created_at          timestamptz DEFAULT NOW(),
  updated_at          timestamptz DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rides_customer ON public.rides(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_rides_driver   ON public.rides(driver_id, status);
CREATE INDEX IF NOT EXISTS idx_rides_status   ON public.rides(status, requested_at DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- FOOD ORDERS TABLE
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.food_orders (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id         uuid NOT NULL REFERENCES auth.users(id),
  vendor_id           uuid NOT NULL REFERENCES auth.users(id),
  delivery_agent_id   uuid REFERENCES auth.users(id),

  delivery_location   geography(POINT, 4326) NOT NULL,
  delivery_address    text NOT NULL,
  vendor_location     geography(POINT, 4326),

  status              text NOT NULL DEFAULT 'placed'
                      CHECK (status IN (
                        'placed','confirmed','preparing','ready_for_pickup',
                        'picked_up','en_route','delivered','cancelled'
                      )),

  items               jsonb NOT NULL DEFAULT '[]',
  subtotal_xaf        numeric(12,2) NOT NULL,
  delivery_fee_xaf    numeric(12,2) DEFAULT 0,
  total_xaf           numeric(12,2) NOT NULL,

  payment_status      text DEFAULT 'pending',
  payment_ref         text,

  special_instructions        text,
  estimated_delivery_minutes  integer,

  placed_at           timestamptz DEFAULT NOW(),
  confirmed_at        timestamptz,
  delivered_at        timestamptz,
  updated_at          timestamptz DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_food_orders_customer ON public.food_orders(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_food_orders_agent    ON public.food_orders(delivery_agent_id, status);
CREATE INDEX IF NOT EXISTS idx_food_orders_vendor   ON public.food_orders(vendor_id, status);

-- ─────────────────────────────────────────────────────────────────────────────
-- PARCEL DELIVERIES TABLE
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.parcels (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id           uuid NOT NULL REFERENCES auth.users(id),
  recipient_name      text NOT NULL,
  recipient_phone     text NOT NULL,
  delivery_agent_id   uuid REFERENCES auth.users(id),
  agent_id            uuid REFERENCES auth.users(id),

  pickup_location     geography(POINT, 4326) NOT NULL,
  pickup_address      text NOT NULL,
  dropoff_location    geography(POINT, 4326) NOT NULL,
  dropoff_address     text NOT NULL,

  status              text NOT NULL DEFAULT 'pending'
                      CHECK (status IN (
                        'pending','assigned','picked_up',
                        'in_transit','delivered','failed','cancelled'
                      )),

  weight_kg           numeric(6,2),
  size                text CHECK (size IN ('small','medium','large','extra_large')),
  fragile             boolean DEFAULT false,
  description         text,

  delivery_fee_xaf    numeric(12,2),
  payment_status      text DEFAULT 'pending',
  payment_ref         text,

  pickup_code         text,
  delivery_code       text,

  created_at          timestamptz DEFAULT NOW(),
  assigned_at         timestamptz,
  delivered_at        timestamptz,
  updated_at          timestamptz DEFAULT NOW()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- PAYMENT RECORDS (synced from Firebase)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.payments (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firebase_ref        text UNIQUE NOT NULL,
  user_id             uuid REFERENCES auth.users(id),

  service_type        text NOT NULL CHECK (service_type IN (
                        'ride','food','parcel','subscription','topup'
                      )),
  service_id          uuid,

  amount_xaf          numeric(12,2) NOT NULL,
  currency            text DEFAULT 'XAF',
  provider            text,
  provider_ref        text,

  status              text NOT NULL DEFAULT 'pending'
                      CHECK (status IN (
                        'pending','processing','completed','failed','refunded'
                      )),

  metadata            jsonb DEFAULT '{}',

  initiated_at        timestamptz DEFAULT NOW(),
  completed_at        timestamptz,
  created_at          timestamptz DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_user     ON public.payments(user_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_firebase ON public.payments(firebase_ref);
CREATE INDEX IF NOT EXISTS idx_payments_service  ON public.payments(service_type, service_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- AGENT ZONES TABLE
-- tracks which agent is assigned to which zone
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.agent_zones (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  zone_name   text NOT NULL,
  zone_area   geography(POLYGON, 4326),
  center      geography(POINT, 4326),
  radius_km   numeric(6,2) DEFAULT 5,
  is_active   boolean DEFAULT true,
  created_at  timestamptz DEFAULT NOW(),
  UNIQUE(agent_id)
);


------------------------------------------------------------------------------
-- SOURCE: 20260607_live_locations_v2.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- live_locations v2 — Firebase-UID-compatible + profile snapshot
-- ============================================================
-- Changes vs v1:
--   • user_id: uuid FK → text PRIMARY KEY  (supports Firebase UIDs)
--   • adds latitude / longitude numeric columns (Realtime-friendly, no PostGIS client needed)
--   • adds display_name, photo_url, vehicle_model (profile snapshot)
--   • role CHECK extended to include 'agent' alias
--   • clean RLS: anon can read, only service role can write
-- ============================================================

-- Drop v1 table (no production data yet)
DROP TABLE IF EXISTS live_locations CASCADE;

CREATE TABLE live_locations (
  user_id        text           PRIMARY KEY,
  role           text           NOT NULL
                   CHECK (role IN ('driver','delivery_agent','agent','handyman','nanny')),
  -- PostGIS geometry for spatial RPC functions (find_nearest_*)
  location       geometry(Point, 4326),
  -- Plain numeric lat/lng so Realtime subscribers can read without PostGIS
  latitude       numeric(10, 7) NOT NULL DEFAULT 0,
  longitude      numeric(10, 7) NOT NULL DEFAULT 0,
  heading        numeric(5,  2),
  speed_kmh      numeric(6,  2),
  is_online      boolean        NOT NULL DEFAULT true,
  is_available   boolean        NOT NULL DEFAULT true,
  -- Profile snapshot — cached from Firestore so the dispatcher needs 0 extra reads
  display_name   text,
  photo_url      text,
  vehicle_type   text,
  vehicle_model  text,
  last_seen_at   timestamptz    NOT NULL DEFAULT now(),
  updated_at     timestamptz    NOT NULL DEFAULT now()
);

-- Spatial index for find_nearest_* RPCs
CREATE INDEX live_locations_location_idx
  ON live_locations USING GIST (location);

-- Partial index for online fleet queries (dispatcher / heat map)
CREATE INDEX live_locations_online_role_idx
  ON live_locations (role, updated_at DESC)
  WHERE is_online = true;

-- ─── Row Level Security ───────────────────────────────────────────────────────

ALTER TABLE live_locations ENABLE ROW LEVEL SECURITY;

-- Anon / authenticated users can SELECT (dispatcher + customer map views)
CREATE POLICY "live_locations_read_public"
  ON live_locations FOR SELECT
  USING (true);

-- Only the service-role key (server-side Next.js) may write
-- The WITH CHECK (true) lets service role bypass even this policy if needed
CREATE POLICY "live_locations_write_service"
  ON live_locations FOR ALL
  USING (current_setting('role') = 'service_role')
  WITH CHECK (current_setting('role') = 'service_role');

-- ─── Realtime publication ─────────────────────────────────────────────────────

-- Remove from publication first (safe if it wasn't there)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime DROP TABLE live_locations;
EXCEPTION WHEN undefined_object OR others THEN NULL;
END $$;

ALTER PUBLICATION supabase_realtime ADD TABLE live_locations;

-- ─── Update the update_my_location RPC for v2 schema ────────────────────────
-- (used by Supabase-authed web sessions; Next.js API uses service role directly)

CREATE OR REPLACE FUNCTION update_my_location(
  lat       numeric,
  lng       numeric,
  heading   numeric DEFAULT NULL,
  speed_kmh numeric DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  -- Derive role from the calling user's metadata (set at Supabase signup)
  SELECT COALESCE(raw_user_meta_data->>'role', 'driver')
  INTO v_role
  FROM auth.users
  WHERE id::text = auth.uid()::text;

  INSERT INTO live_locations (
    user_id, role, location, latitude, longitude,
    heading, speed_kmh, is_online, is_available, last_seen_at, updated_at
  )
  VALUES (
    auth.uid()::text,
    COALESCE(v_role, 'driver'),
    ST_SetSRID(ST_MakePoint(lng, lat), 4326),
    lat, lng,
    update_my_location.heading,
    update_my_location.speed_kmh,
    true, true,
    now(), now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    location     = EXCLUDED.location,
    latitude     = EXCLUDED.latitude,
    longitude    = EXCLUDED.longitude,
    heading      = COALESCE(EXCLUDED.heading,    live_locations.heading),
    speed_kmh    = COALESCE(EXCLUDED.speed_kmh,  live_locations.speed_kmh),
    is_online    = true,
    last_seen_at = now(),
    updated_at   = now();
END;
$$;

-- ─── Update find_nearest_driver for v2 schema (uses latitude/longitude columns now) ─

CREATE OR REPLACE FUNCTION find_nearest_driver(
  customer_lat     numeric,
  customer_lng     numeric,
  vehicle_type     text    DEFAULT 'car',
  search_radius_km numeric DEFAULT 10
)
RETURNS TABLE (
  user_id          text,
  distance_meters  numeric,
  latitude         numeric,
  longitude        numeric,
  heading          numeric,
  speed_kmh        numeric,
  vehicle_type     text,
  display_name     text,
  photo_url        text,
  last_seen_at     timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    ll.user_id,
    ROUND(ST_Distance(
      ll.location::geography,
      ST_SetSRID(ST_MakePoint(customer_lng, customer_lat), 4326)::geography
    )::numeric, 2)              AS distance_meters,
    ll.latitude,
    ll.longitude,
    ll.heading,
    ll.speed_kmh,
    ll.vehicle_type,
    ll.display_name,
    ll.photo_url,
    ll.last_seen_at
  FROM live_locations ll
  WHERE
    ll.role         = 'driver'
    AND ll.is_online    = true
    AND ll.is_available = true
    AND (find_nearest_driver.vehicle_type IS NULL
         OR ll.vehicle_type = find_nearest_driver.vehicle_type)
    AND ST_DWithin(
      ll.location::geography,
      ST_SetSRID(ST_MakePoint(customer_lng, customer_lat), 4326)::geography,
      search_radius_km * 1000
    )
    AND ll.updated_at > now() - interval '2 minutes'
  ORDER BY distance_meters ASC
  LIMIT 10;
$$;

-- ─── Update find_nearest_delivery_agent ──────────────────────────────────────

CREATE OR REPLACE FUNCTION find_nearest_delivery_agent(
  delivery_lat     numeric,
  delivery_lng     numeric,
  search_radius_km numeric DEFAULT 8
)
RETURNS TABLE (
  user_id         text,
  distance_meters numeric,
  latitude        numeric,
  longitude       numeric,
  display_name    text,
  photo_url       text,
  last_seen_at    timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    ll.user_id,
    ROUND(ST_Distance(
      ll.location::geography,
      ST_SetSRID(ST_MakePoint(delivery_lng, delivery_lat), 4326)::geography
    )::numeric, 2) AS distance_meters,
    ll.latitude, ll.longitude,
    ll.display_name, ll.photo_url,
    ll.last_seen_at
  FROM live_locations ll
  WHERE
    ll.role IN ('delivery_agent', 'agent')
    AND ll.is_online    = true
    AND ll.is_available = true
    AND ST_DWithin(
      ll.location::geography,
      ST_SetSRID(ST_MakePoint(delivery_lng, delivery_lat), 4326)::geography,
      search_radius_km * 1000
    )
    AND ll.updated_at > now() - interval '2 minutes'
  ORDER BY distance_meters ASC
  LIMIT 5;
$$;

-- ─── New: find_all_online_fleet (dispatcher / heat map) ──────────────────────

CREATE OR REPLACE FUNCTION find_all_online_fleet(
  bounding_lat_min numeric DEFAULT -90,
  bounding_lat_max numeric DEFAULT  90,
  bounding_lng_min numeric DEFAULT -180,
  bounding_lng_max numeric DEFAULT  180
)
RETURNS TABLE (
  user_id       text,
  role          text,
  latitude      numeric,
  longitude     numeric,
  heading       numeric,
  speed_kmh     numeric,
  is_available  boolean,
  display_name  text,
  photo_url     text,
  vehicle_type  text,
  vehicle_model text,
  updated_at    timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    ll.user_id, ll.role,
    ll.latitude, ll.longitude,
    ll.heading, ll.speed_kmh,
    ll.is_available,
    ll.display_name, ll.photo_url,
    ll.vehicle_type, ll.vehicle_model,
    ll.updated_at
  FROM live_locations ll
  WHERE
    ll.is_online = true
    AND ll.latitude  BETWEEN bounding_lat_min AND bounding_lat_max
    AND ll.longitude BETWEEN bounding_lng_min AND bounding_lng_max
    AND ll.updated_at > now() - interval '5 minutes'
  ORDER BY ll.updated_at DESC;
$$;


------------------------------------------------------------------------------
-- SOURCE: 20260607_rls_policies.sql (byte-true)
------------------------------------------------------------------------------

-- EataLyft Geo Services — RLS Policies + Realtime Publication

-- ─────────────────────────────────────────────────────────────────────────────
-- live_locations
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.live_locations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "actors can update own location"
  ON public.live_locations FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "customers can see nearby drivers"
  ON public.live_locations FOR SELECT
  USING (
    is_online = true
    AND is_available = true
    AND auth.uid() IS NOT NULL
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- rides
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.rides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "customers see own rides"
  ON public.rides FOR SELECT
  USING (customer_id = auth.uid());

CREATE POLICY "drivers see assigned rides"
  ON public.rides FOR SELECT
  USING (driver_id = auth.uid());

CREATE POLICY "customers create rides"
  ON public.rides FOR INSERT
  WITH CHECK (customer_id = auth.uid());

CREATE POLICY "driver updates own ride"
  ON public.rides FOR UPDATE
  USING (driver_id = auth.uid());

CREATE POLICY "admins see all rides"
  ON public.rides FOR ALL
  USING (
    auth.jwt()->'app_metadata'->>'role' IN ('superadmin','admin','dispatch')
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- food_orders
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.food_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "customers see own food orders"
  ON public.food_orders FOR SELECT
  USING (customer_id = auth.uid());

CREATE POLICY "vendors see their orders"
  ON public.food_orders FOR SELECT
  USING (vendor_id = auth.uid());

CREATE POLICY "agents see assigned food orders"
  ON public.food_orders FOR SELECT
  USING (delivery_agent_id = auth.uid());

CREATE POLICY "customers create food orders"
  ON public.food_orders FOR INSERT
  WITH CHECK (customer_id = auth.uid());

CREATE POLICY "admins manage food orders"
  ON public.food_orders FOR ALL
  USING (
    auth.jwt()->'app_metadata'->>'role' IN ('superadmin','admin','dispatch')
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- parcels
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.parcels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "senders see own parcels"
  ON public.parcels FOR SELECT
  USING (sender_id = auth.uid());

CREATE POLICY "agents see assigned parcels"
  ON public.parcels FOR SELECT
  USING (
    delivery_agent_id = auth.uid()
    OR agent_id = auth.uid()
  );

CREATE POLICY "senders create parcels"
  ON public.parcels FOR INSERT
  WITH CHECK (sender_id = auth.uid());

CREATE POLICY "admins manage parcels"
  ON public.parcels FOR ALL
  USING (
    auth.jwt()->'app_metadata'->>'role' IN ('superadmin','admin','dispatch')
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- payments (read-only from client — writes come from Firebase sync)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users see own payments"
  ON public.payments FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "admins see all payments"
  ON public.payments FOR ALL
  USING (
    auth.jwt()->'app_metadata'->>'role' IN ('superadmin','admin','accountant')
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- agent_zones
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.agent_zones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "agents see own zone"
  ON public.agent_zones FOR SELECT
  USING (agent_id = auth.uid());

CREATE POLICY "admins manage zones"
  ON public.agent_zones FOR ALL
  USING (
    auth.jwt()->'app_metadata'->>'role' IN ('superadmin','admin','dispatch')
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- REALTIME PUBLICATION
-- Enable Supabase Realtime for all geo-service tables
-- ─────────────────────────────────────────────────────────────────────────────
ALTER PUBLICATION supabase_realtime
  ADD TABLE public.live_locations,
            public.rides,
            public.food_orders,
            public.parcels,
            public.payments;


------------------------------------------------------------------------------
-- SOURCE: 20260817_webhook_rls_realtime.sql (byte-true)
------------------------------------------------------------------------------

-- ═══════════════════════════════════════════════════════════════════════════════════
-- EataLyft Supabase — RLS Policies & Webhook Idempotency Table
-- ═══════════════════════════════════════════════════════════════════════════════════
-- File: supabase/migrations/20260817_webhook_rls_realtime.sql
-- Run this file in the Supabase SQL Editor (Dashboard → SQL Editor → New Query)
-- This migration is idempotent (safe to re-run)

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 1: Webhook Idempotency Table
-- ───────────────────────────────────────────────────────────────────────────────────
-- Tracks processed webhooks to prevent double-crediting and duplicate processing
-- This table is the source of truth for idempotency guards

CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Event identification
  event_id TEXT NOT NULL UNIQUE,      -- X-MeSomb-Webhook-Event-Id or body.id
  event_type TEXT,                    -- payment.transaction.succeeded, etc.
  source TEXT DEFAULT 'mesomb',       -- mesomb | supabase | external
  
  -- Transaction reference (idempotency key)
  transaction_ref TEXT NOT NULL UNIQUE,  -- EATALYFT-WALLET-UID-TIMESTAMP
  
  -- Event metadata
  payload JSONB NOT NULL,              -- Full webhook payload (for audit)
  signature_verified BOOLEAN DEFAULT false,
  
  -- Processing status
  status TEXT DEFAULT 'received',      -- received | processing | processed | failed
  processed_at TIMESTAMPTZ,
  
  -- Retry information
  attempt_count INTEGER DEFAULT 1,
  last_error TEXT,
  retry_at TIMESTAMPTZ,
  max_retries INTEGER DEFAULT 3,
  
  -- Timestamps
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast lookup during idempotency checks
CREATE INDEX IF NOT EXISTS idx_webhook_event_id ON webhook_events(event_id);
CREATE INDEX IF NOT EXISTS idx_webhook_transaction_ref ON webhook_events(transaction_ref);
CREATE INDEX IF NOT EXISTS idx_webhook_status ON webhook_events(status);
CREATE INDEX IF NOT EXISTS idx_webhook_received_at ON webhook_events(received_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_source_status ON webhook_events(source, status);

-- Composite index for retry processing
CREATE INDEX IF NOT EXISTS idx_webhook_retry_scan ON webhook_events(status, retry_at)
  WHERE status = 'failed' AND retry_at IS NOT NULL;

-- Enable real-time subscriptions for webhook events
ALTER TABLE webhook_events REPLICA IDENTITY FULL;

-- Enable RLS
ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 2: RLS Policies for Payments Table
-- ───────────────────────────────────────────────────────────────────────────────────
-- Users can only see their own payment records
-- Admins can see all payments

-- Policy: Users can view their own payments
CREATE POLICY payments_user_read ON payments
  FOR SELECT
  USING (user_id = auth.uid());

-- Policy: Service can insert payments (for webhook processing)
CREATE POLICY payments_service_insert ON payments
  FOR INSERT
  WITH CHECK (true);  -- Allow microservice to insert via service role

-- Policy: Service can update payments (for status changes)
CREATE POLICY payments_service_update ON payments
  FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- Policy: Admins can view all payments
CREATE POLICY payments_admin_read ON payments
  FOR SELECT
  USING (is_admin());

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 3: RLS Policies for Wallets
-- ───────────────────────────────────────────────────────────────────────────────────
-- Users can only see their own wallet
-- Admins can see all wallets

-- Policy: Users can view their own wallet
CREATE POLICY wallets_user_read ON wallets
  FOR SELECT
  USING (uid = auth.uid());

-- Policy: Users can view their wallet transactions
CREATE POLICY wallets_user_update ON wallets
  FOR UPDATE
  USING (uid = auth.uid())
  WITH CHECK (uid = auth.uid());

-- Policy: Service can update wallets (for crediting)
CREATE POLICY wallets_service_update ON wallets
  FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- Policy: Admins can view all wallets
CREATE POLICY wallets_admin_read ON wallets
  FOR SELECT
  USING (is_admin());

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 4: RLS Policies for Wallet Transactions
-- ───────────────────────────────────────────────────────────────────────────────────
-- Users can only see their own transaction history
-- Admins can see all transactions

-- Policy: Users can view their own transactions
CREATE POLICY wallet_tx_user_read ON wallet_transactions
  FOR SELECT
  USING (uid = auth.uid());

-- Policy: Service can insert transactions
CREATE POLICY wallet_tx_service_insert ON wallet_transactions
  FOR INSERT
  WITH CHECK (true);

-- Policy: Admins can view all transactions
CREATE POLICY wallet_tx_admin_read ON wallet_transactions
  FOR SELECT
  USING (is_admin());

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 5: RLS Policies for Webhook Events (Audit Table)
-- ───────────────────────────────────────────────────────────────────────────────────
-- Service role can read/write webhooks
-- Admins can view all webhook events
-- Regular users cannot access

-- Policy: Admins can view webhook events
CREATE POLICY webhook_events_admin_read ON webhook_events
  FOR SELECT
  USING (is_admin());

-- Policy: Service can insert webhook events
CREATE POLICY webhook_events_insert ON webhook_events
  FOR INSERT
  WITH CHECK (true);

-- Policy: Service can update webhook events
CREATE POLICY webhook_events_update ON webhook_events
  FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 6: Helper Functions for Idempotency
-- ───────────────────────────────────────────────────────────────────────────────────

-- Function: Check if webhook event has been processed
CREATE OR REPLACE FUNCTION is_webhook_processed(
  p_event_id TEXT,
  p_transaction_ref TEXT
)
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM webhook_events
    WHERE (event_id = p_event_id OR transaction_ref = p_transaction_ref)
      AND status IN ('processed', 'processing')
  );
$$;

-- Function: Mark webhook as processed
CREATE OR REPLACE FUNCTION mark_webhook_processed(
  p_event_id TEXT,
  p_transaction_ref TEXT,
  p_payload JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_webhook_id UUID;
BEGIN
  -- Insert or update webhook record
  INSERT INTO webhook_events (event_id, transaction_ref, payload, status)
  VALUES (p_event_id, p_transaction_ref, p_payload, 'processed')
  ON CONFLICT (event_id) DO UPDATE
    SET status = 'processed', processed_at = NOW(), updated_at = NOW()
  RETURNING id INTO v_webhook_id;
  
  RETURN v_webhook_id;
END;
$$;

-- Function: Check if payment status can be updated (idempotent)
CREATE OR REPLACE FUNCTION can_update_payment_status(
  p_firebase_ref TEXT,
  p_new_status TEXT
)
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
AS $$
  SELECT CASE 
    -- Don't regress from success
    WHEN (SELECT status FROM payments WHERE firebase_ref = p_firebase_ref) = 'completed'
      AND p_new_status != 'completed'
      THEN FALSE
    
    -- Allow status transitions
    ELSE TRUE
  END;
$$;

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 7: Enable Real-time Subscriptions
-- ───────────────────────────────────────────────────────────────────────────────────
-- Allow clients to subscribe to real-time updates via PostgREST

-- Payments: Enable real-time for all users (filtered by RLS)
ALTER TABLE payments REPLICA IDENTITY FULL;

-- Wallets: Enable real-time for all users (filtered by RLS)
ALTER TABLE wallets REPLICA IDENTITY FULL;

-- Wallet Transactions: Enable real-time for all users (filtered by RLS)
ALTER TABLE wallet_transactions REPLICA IDENTITY FULL;

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 8: Trigger: Auto-update webhook event status
-- ───────────────────────────────────────────────────────────────────────────────────
-- Automatically update webhook_events timestamp when payment status changes

CREATE OR REPLACE FUNCTION update_webhook_processed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Update webhook event status when payment is completed
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    UPDATE webhook_events
    SET status = 'processed', processed_at = NOW(), updated_at = NOW()
    WHERE transaction_ref = NEW.firebase_ref;
  END IF;
  
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payments_update_webhook_trigger ON payments;
CREATE TRIGGER payments_update_webhook_trigger
  AFTER UPDATE ON payments
  FOR EACH ROW
  EXECUTE FUNCTION update_webhook_processed();

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 9: Create Admin Helper Function
-- ───────────────────────────────────────────────────────────────────────────────────
-- Determine if current user is admin (used in RLS policies)

CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM admins
    WHERE uid = auth.uid() AND status = 'active'
  );
$$;

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 10: Cleanup & Maintenance Views
-- ───────────────────────────────────────────────────────────────────────────────────
-- View: Failed webhooks requiring retry

CREATE OR REPLACE VIEW failed_webhooks AS
SELECT
  id,
  event_id,
  transaction_ref,
  status,
  last_error,
  attempt_count,
  retry_at,
  CURRENT_TIMESTAMP - received_at as age
FROM webhook_events
WHERE status = 'failed' AND attempt_count < max_retries
ORDER BY retry_at ASC NULLS FIRST;

-- View: Payment status dashboard (admin only)

CREATE OR REPLACE VIEW payment_status_summary AS
SELECT
  status,
  COUNT(*) as count,
  SUM(amount_xaf) as total_xaf,
  MIN(created_at) as oldest,
  MAX(created_at) as newest
FROM payments
GROUP BY status;

-- View: Wallet ledger per user (user-specific)

CREATE OR REPLACE VIEW wallet_balance_audit AS
SELECT
  w.uid,
  w.balance_xaf,
  w.total_credited,
  w.total_debited,
  COUNT(DISTINCT wt.id) as transaction_count,
  MAX(wt.created_at) as last_transaction_at
FROM wallets w
LEFT JOIN wallet_transactions wt ON w.id = wt.wallet_id
GROUP BY w.id, w.uid, w.balance_xaf, w.total_credited, w.total_debited;

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 11: Grant Permissions
-- ───────────────────────────────────────────────────────────────────────────────────
-- Ensure service role can access all tables
-- Client role is restricted by RLS policies

GRANT SELECT, INSERT, UPDATE, DELETE ON webhook_events TO service_role;
GRANT SELECT, INSERT, UPDATE ON payments TO service_role;
GRANT SELECT, INSERT, UPDATE ON wallets TO service_role;
GRANT SELECT, INSERT ON wallet_transactions TO service_role;

-- Allow authenticated users to select their data (RLS enforces filtering)
GRANT SELECT ON payments TO authenticated;
GRANT SELECT ON wallets TO authenticated;
GRANT SELECT ON wallet_transactions TO authenticated;

-- Allow views to be queried
GRANT SELECT ON payment_status_summary TO authenticated;
GRANT SELECT ON wallet_balance_audit TO authenticated;

-- ───────────────────────────────────────────────────────────────────────────────────
-- SECTION 12: Verification
-- ───────────────────────────────────────────────────────────────────────────────────
-- Run these checks to verify RLS is working correctly

-- Check: Verify webhook_events table exists
-- SELECT COUNT(*) as webhook_events_count FROM webhook_events;

-- Check: Verify RLS is enabled on all payment tables
-- SELECT schemaname, tablename, rowsecurity FROM pg_tables
--   WHERE tablename IN ('webhook_events', 'payments', 'wallets', 'wallet_transactions');

-- Check: Verify RLS policies exist
-- SELECT schemaname, tablename, policyname FROM pg_policies
--   WHERE schemaname = 'public'
--   ORDER BY tablename, policyname;

-- ───────────────────────────────────────────────────────────────────────────────────
-- END OF MIGRATION
-- ───────────────────────────────────────────────────────────────────────────────────


------------------------------------------------------------------------------
-- SOURCE: 20260820_dashboard_media_storage.sql (byte-true)
------------------------------------------------------------------------------

-- EataLyft shared media storage for dashboard ads, promos, service cards and admin uploads.
-- Apply in Supabase SQL Editor or through the migration runner.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  10485760,
  array['image/jpeg','image/png','image/webp','image/gif','image/avif','application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null default 'media',
  object_key text not null unique,
  public_url text not null,
  original_name text,
  mime_type text,
  size_bytes bigint,
  folder text not null default 'general',
  owner_uid text,
  firestore_collection text,
  firestore_doc_id text,
  firestore_field text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists media_assets_folder_created_idx
  on public.media_assets (folder, created_at desc);
create index if not exists media_assets_firestore_target_idx
  on public.media_assets (firestore_collection, firestore_doc_id);

alter table public.media_assets enable row level security;

drop policy if exists media_assets_public_read on public.media_assets;
create policy media_assets_public_read
  on public.media_assets for select
  using (true);

-- Writes are performed by the server with the Supabase service role.
drop policy if exists media_assets_service_write on public.media_assets;
create policy media_assets_service_write
  on public.media_assets for all
  using (false)
  with check (false);

drop policy if exists media_bucket_public_read on storage.objects;
create policy media_bucket_public_read
  on storage.objects for select
  using (bucket_id = 'media');

-- Uploads, updates and deletes are server-side only through the service role.
drop policy if exists media_bucket_service_write on storage.objects;
create policy media_bucket_service_write
  on storage.objects for all
  using (false)
  with check (false);

comment on table public.media_assets is 'Server-managed Supabase media metadata with optional Firestore document link.';


------------------------------------------------------------------------------
-- SOURCE: 20260820_payments_firebase_ref_unique.sql (byte-true)
------------------------------------------------------------------------------

-- Ensure payment mirror upserts can conflict on the stable Firebase reference.
-- The live EataPay Supabase table had firebase_ref but no unique constraint,
-- which caused PostgREST to reject onConflict=firebase_ref.
ALTER TABLE public.payments
  ADD CONSTRAINT payments_firebase_ref_key UNIQUE (firebase_ref);

COMMENT ON CONSTRAINT payments_firebase_ref_key ON public.payments IS
  'Stable idempotency key used by the EataLyft Firestore-to-Supabase payment mirror';

NOTIFY pgrst, 'reload schema';

-- End of migration.



------------------------------------------------------------------------------
-- SOURCE: 20260920_hotels.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft — Supabase Migration: Hotels module (Phase 5, booking.com-style)
-- Properties, rooms, rate plans, per-night availability with RPC row-locked
-- holds (no double booking), idempotent bookings, ledger payments,
-- cancellation policies, reviews (completed stays only), manager payouts.
-- Money = INTEGER MINOR UNITS. Run: npx supabase db push
-- ============================================================

-- ── 1. properties ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.hotel_properties (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_uid      TEXT NOT NULL,                       -- hotel manager Firebase UID
  name             TEXT NOT NULL,
  property_type    TEXT NOT NULL DEFAULT 'hotel'
                   CHECK (property_type IN ('hotel','guesthouse','motel','resort','lodge','apartment')),
  stars            INTEGER NOT NULL DEFAULT 3 CHECK (stars BETWEEN 0 AND 5),
  description      TEXT NOT NULL DEFAULT '',
  country_code     CHAR(2) NOT NULL DEFAULT 'CM',
  city_name        TEXT NOT NULL DEFAULT '',
  address          TEXT NOT NULL DEFAULT '',
  lat              DOUBLE PRECISION,
  lng              DOUBLE PRECISION,
  amenities        JSONB NOT NULL DEFAULT '[]',
  photos           JSONB NOT NULL DEFAULT '[]',
  policies         JSONB NOT NULL DEFAULT '{}',         -- check-in/out times, house rules
  free_cancellation BOOLEAN NOT NULL DEFAULT TRUE,
  status           TEXT NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft','pending_review','live','paused','rejected')),
  rejection_reason TEXT,
  rating           NUMERIC(3,2) NOT NULL DEFAULT 0,
  review_count     INTEGER NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hotels_scope  ON public.hotel_properties (country_code, city_name, status);
CREATE INDEX IF NOT EXISTS idx_hotels_manager ON public.hotel_properties (manager_uid);

-- ── 2. room types ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.hotel_room_types (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id  UUID NOT NULL REFERENCES public.hotel_properties(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  capacity     INTEGER NOT NULL DEFAULT 2 CHECK (capacity BETWEEN 1 AND 16),
  beds         TEXT NOT NULL DEFAULT '',
  size_m2      INTEGER,
  amenities    JSONB NOT NULL DEFAULT '[]',
  photos       JSONB NOT NULL DEFAULT '[]',
  base_price_minor BIGINT NOT NULL CHECK (base_price_minor >= 0),
  currency     TEXT NOT NULL DEFAULT 'XAF',
  total_rooms  INTEGER NOT NULL DEFAULT 1 CHECK (total_rooms >= 1),
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rooms_property ON public.hotel_room_types (property_id);

-- ── 3. rate plans (per-date/season overrides) ───────────────
CREATE TABLE IF NOT EXISTS public.hotel_rate_plans (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_type_id   UUID NOT NULL REFERENCES public.hotel_room_types(id) ON DELETE CASCADE,
  name           TEXT NOT NULL DEFAULT 'Standard',
  start_date     DATE NOT NULL,
  end_date       DATE NOT NULL,
  price_minor    BIGINT NOT NULL CHECK (price_minor >= 0),
  min_stay       INTEGER NOT NULL DEFAULT 1,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date >= start_date)
);

-- ── 4. availability (per night; booked incremented under row lock) ──
CREATE TABLE IF NOT EXISTS public.hotel_availability (
  room_type_id UUID NOT NULL REFERENCES public.hotel_room_types(id) ON DELETE CASCADE,
  night        DATE NOT NULL,
  allotted     INTEGER NOT NULL DEFAULT 1 CHECK (allotted >= 0),
  booked       INTEGER NOT NULL DEFAULT 0 CHECK (booked >= 0),
  closed       BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (room_type_id, night)
);

-- ── 5. temporary holds (15-min expiry, lazy-released) ───────
CREATE TABLE IF NOT EXISTS public.booking_holds (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_uid      TEXT NOT NULL,
  room_type_id  UUID NOT NULL REFERENCES public.hotel_room_types(id) ON DELETE CASCADE,
  check_in      DATE NOT NULL,
  check_out     DATE NOT NULL,
  guests        INTEGER NOT NULL DEFAULT 1,
  expires_at    TIMESTAMPTZ NOT NULL,
  consumed      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (check_out > check_in)
);
CREATE INDEX IF NOT EXISTS idx_holds_room ON public.booking_holds (room_type_id, expires_at);

-- ── 6. bookings (idempotent) ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.hotel_bookings (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code             TEXT NOT NULL UNIQUE,                -- e-voucher code
  idempotency_key  TEXT NOT NULL UNIQUE,
  user_uid         TEXT NOT NULL,
  property_id      UUID NOT NULL REFERENCES public.hotel_properties(id),
  room_type_id     UUID NOT NULL REFERENCES public.hotel_room_types(id),
  check_in         DATE NOT NULL,
  check_out        DATE NOT NULL,
  guests           INTEGER NOT NULL DEFAULT 1,
  guest_name       TEXT NOT NULL DEFAULT '',
  guest_phone      TEXT NOT NULL DEFAULT '',
  guest_email      TEXT NOT NULL DEFAULT '',
  nights           INTEGER NOT NULL,
  subtotal_minor   BIGINT NOT NULL,
  taxes_minor      BIGINT NOT NULL DEFAULT 0,
  fees_minor       BIGINT NOT NULL DEFAULT 0,
  total_minor      BIGINT NOT NULL,
  currency         TEXT NOT NULL DEFAULT 'XAF',
  commission_minor BIGINT NOT NULL DEFAULT 0,
  status           TEXT NOT NULL DEFAULT 'confirmed'
                   CHECK (status IN ('pending','confirmed','checked_in','completed','cancelled','disputed','refunded')),
  payment_status   TEXT NOT NULL DEFAULT 'paid',
  cancel_reason    TEXT,
  dispute_note     TEXT,
  checked_in_at    TIMESTAMPTZ,
  checked_out_at   TIMESTAMPTZ,
  completed_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hbookings_user     ON public.hotel_bookings (user_uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hbookings_property ON public.hotel_bookings (property_id, check_in);

-- ── 7. ledger payments ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.booking_payments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id   UUID NOT NULL REFERENCES public.hotel_bookings(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('charge','refund','commission','payout')),
  amount_minor BIGINT NOT NULL,
  currency     TEXT NOT NULL DEFAULT 'XAF',
  status       TEXT NOT NULL DEFAULT 'completed',
  reference    TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 8. cancellation policies ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.hotel_cancellation_policies (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id      UUID NOT NULL REFERENCES public.hotel_properties(id) ON DELETE CASCADE,
  hours_before     INTEGER NOT NULL,                    -- free-cancel until this many hours prior
  refund_pct       INTEGER NOT NULL CHECK (refund_pct BETWEEN 0 AND 100),
  UNIQUE (property_id, hours_before)
);

-- ── 9. reviews (completed stays only — enforced in API) ─────
CREATE TABLE IF NOT EXISTS public.hotel_reviews (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id   UUID NOT NULL UNIQUE REFERENCES public.hotel_bookings(id) ON DELETE CASCADE,
  property_id  UUID NOT NULL REFERENCES public.hotel_properties(id) ON DELETE CASCADE,
  user_uid     TEXT NOT NULL,
  rating       INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title        TEXT NOT NULL DEFAULT '',
  body         TEXT NOT NULL DEFAULT '',
  reply        TEXT,
  status       TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live','hidden','flagged')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 10. manager payouts (payable after check-in) ────────────
CREATE TABLE IF NOT EXISTS public.manager_payouts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_uid  TEXT NOT NULL,
  booking_id   UUID NOT NULL REFERENCES public.hotel_bookings(id),
  amount_minor BIGINT NOT NULL,
  currency     TEXT NOT NULL DEFAULT 'XAF',
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','payable','paid','cancelled')),
  paid_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mpayouts_manager ON public.manager_payouts (manager_uid, status);

-- ── RLS: public reads (live properties, live reviews); rest service-role ──
ALTER TABLE public.hotel_properties            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hotel_room_types            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hotel_rate_plans            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hotel_availability          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_holds               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hotel_bookings              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_payments            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hotel_cancellation_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hotel_reviews               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manager_payouts             ENABLE ROW LEVEL SECURITY;

CREATE POLICY "hotels: public live read" ON public.hotel_properties
  FOR SELECT USING (status = 'live');
CREATE POLICY "rooms: public read" ON public.hotel_room_types
  FOR SELECT USING (is_active = TRUE);
CREATE POLICY "reviews: public live read" ON public.hotel_reviews
  FOR SELECT USING (status = 'live');

REVOKE ALL ON public.hotel_properties            FROM anon, authenticated;
REVOKE ALL ON public.hotel_room_types            FROM anon, authenticated;
REVOKE ALL ON public.hotel_rate_plans            FROM anon, authenticated;
REVOKE ALL ON public.hotel_availability          FROM anon, authenticated;
REVOKE ALL ON public.booking_holds               FROM anon, authenticated;
REVOKE ALL ON public.hotel_bookings              FROM anon, authenticated;
REVOKE ALL ON public.booking_payments            FROM anon, authenticated;
REVOKE ALL ON public.hotel_cancellation_policies FROM anon, authenticated;
REVOKE ALL ON public.hotel_reviews               FROM anon, authenticated;
REVOKE ALL ON public.manager_payouts             FROM anon, authenticated;
GRANT SELECT ON public.hotel_properties TO anon, authenticated;
GRANT SELECT ON public.hotel_room_types TO anon, authenticated;
GRANT SELECT ON public.hotel_reviews    TO anon, authenticated;

-- ── 11. Row-locked hold function (prevents double booking) ──
-- Locks each night row FOR UPDATE, releases the caller's expired holds
-- piggyback, then reserves qty if capacity allows. Returns per-night ok.
CREATE OR REPLACE FUNCTION public.hold_hotel_inventory(
  p_user_uid TEXT,
  p_room_type_id UUID,
  p_check_in DATE,
  p_check_out DATE,
  p_guests INTEGER,
  p_ttl_seconds INTEGER DEFAULT 900
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  d DATE;
  v_allotted INTEGER;
  v_booked INTEGER;
  v_closed BOOLEAN;
  v_hold_id UUID;
BEGIN
  IF p_check_out <= p_check_in THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'BAD_DATES');
  END IF;
  IF p_check_out - p_check_in > 60 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'STAY_TOO_LONG');
  END IF;

  -- Piggyback: release this room's expired unconsumed holds first.
  UPDATE public.booking_holds SET consumed = TRUE
  WHERE room_type_id = p_room_type_id AND consumed = FALSE AND expires_at <= NOW();

  d := p_check_in;
  WHILE d < p_check_out LOOP
    SELECT allotted, booked, closed INTO v_allotted, v_booked, v_closed
    FROM public.hotel_availability
    WHERE room_type_id = p_room_type_id AND night = d
    FOR UPDATE;
    IF NOT FOUND THEN
      -- Default night: capacity from room type.
      SELECT total_rooms INTO v_allotted FROM public.hotel_room_types WHERE id = p_room_type_id;
      IF v_allotted IS NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'NO_ROOM');
      END IF;
      INSERT INTO public.hotel_availability (room_type_id, night, allotted, booked)
      VALUES (p_room_type_id, d, v_allotted, 0)
      ON CONFLICT (room_type_id, night) DO NOTHING;
      SELECT allotted, booked, closed INTO v_allotted, v_booked, v_closed
      FROM public.hotel_availability
      WHERE room_type_id = p_room_type_id AND night = d
      FOR UPDATE;
    END IF;
    IF v_closed OR v_booked + 1 > v_allotted THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'SOLD_OUT', 'night', d);
    END IF;
    UPDATE public.hotel_availability SET booked = booked + 1
    WHERE room_type_id = p_room_type_id AND night = d;
    d := d + 1;
  END LOOP;

  INSERT INTO public.booking_holds (user_uid, room_type_id, check_in, check_out, guests, expires_at)
  VALUES (p_user_uid, p_room_type_id, p_check_in, p_check_out, p_guests, NOW() + (p_ttl_seconds || ' seconds')::INTERVAL)
  RETURNING id INTO v_hold_id;

  RETURN jsonb_build_object('ok', TRUE, 'hold_id', v_hold_id);
END;
$$;

-- ── 12. Seeds: commission knob ──
INSERT INTO public.app_settings (key, value, description) VALUES
  ('hotel_commission_pct', '10', 'Platform commission % on hotel bookings')
ON CONFLICT (key) DO NOTHING;


------------------------------------------------------------------------------
-- SOURCE: 20260920_kyc_didit.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft — Supabase Migration: KYC / Identity Verification (Didit)
-- XAF base untouched. All user_ids are Firebase UIDs (TEXT), matching
-- the FX `user_currency_preferences` pattern: per-user reads go through
-- the API (service role + Firebase verifyToken), never raw SQL.
-- Money/limits are INTEGER MINOR UNITS. Run: npx supabase db push
-- Reverse: 20260920_kyc_didit_reverse.sql
-- ============================================================

-- ── Internal status enum (app-side only; provider strings never leak) ──
DO $$ BEGIN
  CREATE TYPE kyc_status AS ENUM (
    'NOT_STARTED','PENDING','IN_REVIEW','VERIFIED','REJECTED','EXPIRED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ════════════════════════════════════════════════════════════
-- 1. kyc_profiles — one row per user (canonical state)
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.kyc_profiles (
  user_id               TEXT PRIMARY KEY,   -- Firebase UID
  status                kyc_status NOT NULL DEFAULT 'NOT_STARTED',
  tier                  INTEGER NOT NULL DEFAULT 0 CHECK (tier BETWEEN 0 AND 2),
  provider              TEXT NOT NULL DEFAULT 'didit',
  current_session_id    TEXT,
  verified_at           TIMESTAMPTZ,
  rejected_reason_code  TEXT,
  attempts              INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_attempt_at       TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ════════════════════════════════════════════════════════════
-- 2. kyc_sessions — every provider session we open
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.kyc_sessions (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              TEXT NOT NULL REFERENCES public.kyc_profiles(user_id) ON DELETE CASCADE,
  provider             TEXT NOT NULL DEFAULT 'didit',
  provider_session_id  TEXT NOT NULL UNIQUE,          -- Didit session_id (ses_…)
  workflow_id          TEXT NOT NULL,
  environment          TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','production')),
  provider_status      TEXT,                           -- raw Didit string (audit only)
  internal_status      kyc_status NOT NULL DEFAULT 'PENDING',
  tier_target          INTEGER NOT NULL DEFAULT 1 CHECK (tier_target BETWEEN 1 AND 2),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at         TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_kyc_sessions_user ON public.kyc_sessions(user_id, created_at DESC);

-- ════════════════════════════════════════════════════════════
-- 3. kyc_results — data minimization: flags + encrypted PII only.
--    NEVER document images / selfies / full OCR extracts.
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.kyc_results (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             TEXT NOT NULL REFERENCES public.kyc_profiles(user_id) ON DELETE CASCADE,
  session_id          UUID NOT NULL REFERENCES public.kyc_sessions(id) ON DELETE CASCADE,
  document_type       TEXT,
  issuing_country     CHAR(2),
  full_name_enc       TEXT,        -- AES-256-GCM, only when a business rule needs it
  dob_enc             TEXT,        -- AES-256-GCM, only when a business rule needs it
  liveness_pass       BOOLEAN,
  face_match_pass     BOOLEAN,
  ip_check_pass       BOOLEAN,
  aml_pass            BOOLEAN,
  address_pass        BOOLEAN,
  is_current          BOOLEAN NOT NULL DEFAULT TRUE,
  retained_until      TIMESTAMPTZ, -- retention deadline; janitor clears past-due rows
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kyc_results_user ON public.kyc_results(user_id, is_current);

-- ════════════════════════════════════════════════════════════
-- 4. kyc_webhook_events — idempotency + audit (payload ENCRYPTED)
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.kyc_webhook_events (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id         TEXT NOT NULL UNIQUE,   -- Didit event_id (reused on retries)
  session_ref      TEXT,                    -- Didit session_id
  signature_valid  BOOLEAN NOT NULL,
  processed_at     TIMESTAMPTZ,
  payload_enc      TEXT NOT NULL,           -- AES-256-GCM raw body
  received_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kyc_webhook_session ON public.kyc_webhook_events(session_ref);

-- ════════════════════════════════════════════════════════════
-- 5. kyc_review_actions — manual admin decisions (fully audited)
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.kyc_review_actions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     TEXT NOT NULL REFERENCES public.kyc_profiles(user_id) ON DELETE CASCADE,
  session_id  UUID REFERENCES public.kyc_sessions(id) ON DELETE SET NULL,
  decision    TEXT NOT NULL CHECK (decision IN ('APPROVED','DECLINED')),
  reason      TEXT NOT NULL,
  actor_id    TEXT NOT NULL,                -- admin Firebase UID
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kyc_review_user ON public.kyc_review_actions(user_id, created_at DESC);

-- ════════════════════════════════════════════════════════════
-- 6. kyc_tier_limits — admin-editable limits (minor units)
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.kyc_tier_limits (
  tier              INTEGER NOT NULL CHECK (tier BETWEEN 0 AND 2),
  currency_code     TEXT NOT NULL DEFAULT 'XAF',
  service           TEXT NOT NULL DEFAULT '*',   -- '*' = all services
  daily_max_minor   BIGINT CHECK (daily_max_minor IS NULL OR daily_max_minor >= 0),
  monthly_max_minor BIGINT CHECK (monthly_max_minor IS NULL OR monthly_max_minor >= 0),
  max_single_minor  BIGINT CHECK (max_single_minor IS NULL OR max_single_minor >= 0),
  updated_by        TEXT,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tier, currency_code, service)
);

-- ════════════════════════════════════════════════════════════
-- 7. integration_credentials — encrypted third-party vault (Phase 6 UI)
--    Secrets are NEVER readable by anon/authenticated: RLS deny-all,
--    service role only. UI shows masked values (last 4) from metadata.
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.integration_credentials (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider        TEXT NOT NULL,                 -- 'didit', 'mesomb', 'fx_ecb', 'mailgun', …
  environment     TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','production')),
  key_name        TEXT NOT NULL,                 -- 'api_key', 'workflow_tier1', 'webhook_secret', …
  value_enc       TEXT NOT NULL,                 -- AES-256-GCM (iv:ciphertext:tag, base64)
  key_version     INTEGER NOT NULL DEFAULT 1,
  hint_last4      TEXT,                          -- masked display, safe for UI
  created_by      TEXT,
  rotated_at      TIMESTAMPTZ,
  last_tested_at  TIMESTAMPTZ,
  last_test_ok    BOOLEAN,
  status          TEXT NOT NULL DEFAULT 'active',
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, environment, key_name)
);

-- ════════════════════════════════════════════════════════════
-- 8. Denormalized fast-check columns on profiles (Firebase-UID join)
-- ════════════════════════════════════════════════════════════
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='profiles') THEN
    ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS kyc_status TEXT NOT NULL DEFAULT 'NOT_STARTED';
    ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS kyc_tier INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

-- ════════════════════════════════════════════════════════════
-- 9. RLS — deny-by-default; service role bypasses for all writes.
--    Per-user reads happen in the API (Firebase verifyToken), never SQL.
-- ════════════════════════════════════════════════════════════
ALTER TABLE public.kyc_profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kyc_sessions            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kyc_results             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kyc_webhook_events      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kyc_review_actions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kyc_tier_limits         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_credentials ENABLE ROW LEVEL SECURITY;

-- Own-status reads happen in the API (Firebase verifyToken), never raw SQL:
-- Firebase UIDs are opaque to auth.uid(), so no per-user SELECT policy exists
-- (deny-by-default + REVOKE below). Limits are finance-readable for consoles.
CREATE POLICY "kyc_limits: finance read" ON public.kyc_tier_limits
  FOR SELECT USING (is_admin() OR is_finance_role());
-- Results / sessions / events / reviews / vault: NO client policies at all
-- (anon + authenticated denied; service role bypasses RLS implicitly).
REVOKE ALL ON public.kyc_profiles            FROM anon, authenticated;
REVOKE ALL ON public.kyc_sessions            FROM anon, authenticated;
REVOKE ALL ON public.kyc_results             FROM anon, authenticated;
REVOKE ALL ON public.kyc_webhook_events      FROM anon, authenticated;
REVOKE ALL ON public.kyc_review_actions      FROM anon, authenticated;
REVOKE ALL ON public.integration_credentials FROM anon, authenticated;
GRANT SELECT ON public.kyc_tier_limits TO authenticated;

-- ════════════════════════════════════════════════════════════
-- 10. Seeds — tier limits (XAF minor), RBAC, knobs
-- ════════════════════════════════════════════════════════════
INSERT INTO public.kyc_tier_limits (tier, currency_code, service, daily_max_minor, monthly_max_minor, max_single_minor, updated_by) VALUES
  (0,'XAF','*',        25000,    200000,    25000, 'seed'),
  (1,'XAF','*',       500000,   5000000,   250000, 'seed'),
  (2,'XAF','*',      5000000, 100000000,  2000000, 'seed'),
  (2,'XAF','transfer',5000000, 100000000,  2000000, 'seed')
ON CONFLICT (tier, currency_code, service) DO NOTHING;

INSERT INTO public.role_permissions (role, permission) VALUES
  ('admin','kyc:view'),('admin','kyc:review'),('admin','kyc:configure'),
  ('superadmin','kyc:view'),('superadmin','kyc:review'),('superadmin','kyc:configure'),
  ('accountant','kyc:view')
ON CONFLICT (role, permission) DO NOTHING;

INSERT INTO public.app_settings (key, value, description) VALUES
  ('kyc_max_attempts',        '3',    'Max verification sessions per user before cooldown'),
  ('kyc_cooldown_hours',      '24',   'Cooldown after exhausting attempts'),
  ('kyc_retention_days',      '365',  'PII retention for kyc_results before janitor purge'),
  ('kyc_reverify_on_expire',  'true', 'Kyc Expired events demote tier to re-verification'),
  ('kyc_workflow_tier1',      '""',   'Didit workflow UUID for Tier 1 (basic ID+liveness+face+IP)'),
  ('kyc_workflow_tier2',      '""',   'Didit workflow UUID for Tier 2 (+AML/PoA enhanced)')
ON CONFLICT (key) DO NOTHING;


------------------------------------------------------------------------------
-- SOURCE: 20260920_listings.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft — Supabase Migration: Listings marketplace (Phase 4)
-- Location-scoped (country/city/neighborhood + PostGIS geo), moderated,
-- KYC-gated publishing (enforced in API, not here). Photos live in the
-- listing-photos bucket (public read, service-role writes).
-- Run: npx supabase db push
-- ============================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ── 1. listings ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.listings (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_uid          TEXT NOT NULL,                       -- realtor Firebase UID
  kind               TEXT NOT NULL CHECK (kind IN ('rent','sale','wanted','hotel','other')),
  category           TEXT NOT NULL DEFAULT 'general',
  status             TEXT NOT NULL DEFAULT 'draft'
                     CHECK (status IN ('draft','pending_review','live','paused','rejected','sold','rented','expired','flagged')),
  title              TEXT NOT NULL,
  description        TEXT NOT NULL DEFAULT '',
  price_minor        BIGINT NOT NULL CHECK (price_minor >= 0),
  currency           TEXT NOT NULL DEFAULT 'XAF',
  country_code       CHAR(2) NOT NULL,
  city_id            UUID REFERENCES public.cities(id) ON DELETE SET NULL,
  city_name          TEXT NOT NULL DEFAULT '',
  neighborhood       TEXT NOT NULL DEFAULT '',
  lat                DOUBLE PRECISION,
  lng                DOUBLE PRECISION,
  geog               GEOGRAPHY(Point, 4326),
  amenities          JSONB NOT NULL DEFAULT '[]',
  photos             JSONB NOT NULL DEFAULT '[]',        -- [{url, order}]
  documents          JSONB NOT NULL DEFAULT '[]',        -- [{url, label}] (title deeds…)
  availability       JSONB NOT NULL DEFAULT '{}',
  views              INTEGER NOT NULL DEFAULT 0,
  saves              INTEGER NOT NULL DEFAULT 0,
  inquiries          INTEGER NOT NULL DEFAULT 0,
  rejection_reason   TEXT,
  featured_until     TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_listings_geo       ON public.listings USING GIST (geog);
CREATE INDEX IF NOT EXISTS idx_listings_scope     ON public.listings (country_code, city_id, status, kind);
CREATE INDEX IF NOT EXISTS idx_listings_owner     ON public.listings (owner_uid, status);
CREATE INDEX IF NOT EXISTS idx_listings_title_trgm ON public.listings USING GIN (title gin_trgm_ops);

-- ── 2. inquiries (contact revealed to participants only) ────────
CREATE TABLE IF NOT EXISTS public.listing_inquiries (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id   UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_uid     TEXT NOT NULL,
  message      TEXT NOT NULL,
  attachments  JSONB NOT NULL DEFAULT '[]',
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','closed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inquiries_listing ON public.listing_inquiries (listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inquiries_user    ON public.listing_inquiries (user_uid, created_at DESC);

-- ── 3. reports / abuse queue ────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.listing_reports (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id   UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  reporter_uid TEXT NOT NULL,
  reason       TEXT NOT NULL,
  detail       TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.listing_reports (status, created_at DESC);

-- ── 4. viewings ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.listing_viewings (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id    UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_uid      TEXT NOT NULL,
  scheduled_at  TIMESTAMPTZ NOT NULL,
  status        TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','done','cancelled')),
  reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_viewings_listing ON public.listing_viewings (listing_id, scheduled_at);

-- ── RLS: public reads live rows; everything else service-role (API) ──
ALTER TABLE public.listings            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_inquiries   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_reports     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_viewings    ENABLE ROW LEVEL SECURITY;

CREATE POLICY "listings: public live read" ON public.listings
  FOR SELECT USING (status = 'live');

REVOKE ALL ON public.listings            FROM anon, authenticated;
REVOKE ALL ON public.listing_inquiries   FROM anon, authenticated;
REVOKE ALL ON public.listing_reports     FROM anon, authenticated;
REVOKE ALL ON public.listing_viewings    FROM anon, authenticated;
GRANT SELECT ON public.listings TO anon, authenticated;

-- ── 5. listing-photos bucket (public read, service-role writes) ──
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('listing-photos','listing-photos',true,5242880,ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS eal_listing_photos_select ON storage.objects;
CREATE POLICY eal_listing_photos_select ON storage.objects
  FOR SELECT USING (bucket_id = 'listing-photos');

-- ── 6. Seeds: realtor listing caps per tier (app_settings JSON) ──
INSERT INTO public.app_settings (key, value, description) VALUES
  ('realtor_live_limits', '{"1": 5, "2": 50}', 'Max LIVE listings per KYC tier')
ON CONFLICT (key) DO NOTHING;


------------------------------------------------------------------------------
-- SOURCE: 20260920_locations.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft — Supabase Migration: Location Registry (countries/cities/
-- neighborhoods) for the location-scoped marketplace + Realtor app.
-- Admin-managed (service role writes); public read of enabled rows.
-- Run: npx supabase db push
-- ============================================================

CREATE TABLE IF NOT EXISTS public.countries (
  code          CHAR(2) PRIMARY KEY,
  name          TEXT NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'XAF',
  is_enabled    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cities (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code  CHAR(2) NOT NULL REFERENCES public.countries(code) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  is_enabled    BOOLEAN NOT NULL DEFAULT TRUE,
  lat           DOUBLE PRECISION,
  lng           DOUBLE PRECISION,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (country_code, name)
);
CREATE INDEX IF NOT EXISTS idx_cities_country ON public.cities(country_code);

CREATE TABLE IF NOT EXISTS public.neighborhoods (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id    UUID NOT NULL REFERENCES public.cities(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (city_id, name)
);
CREATE INDEX IF NOT EXISTS idx_neighborhoods_city ON public.neighborhoods(city_id);

-- RLS: public read (enabled only), writes via service role.
ALTER TABLE public.countries     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cities        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.neighborhoods ENABLE ROW LEVEL SECURITY;

CREATE POLICY "locations: public read countries" ON public.countries
  FOR SELECT USING (is_enabled = TRUE);
CREATE POLICY "locations: public read cities" ON public.cities
  FOR SELECT USING (is_enabled = TRUE);
CREATE POLICY "locations: public read neighborhoods" ON public.neighborhoods
  FOR SELECT USING (is_enabled = TRUE);

REVOKE ALL ON public.countries     FROM anon, authenticated;
REVOKE ALL ON public.cities        FROM anon, authenticated;
REVOKE ALL ON public.neighborhoods FROM anon, authenticated;
GRANT SELECT ON public.countries     TO anon, authenticated;
GRANT SELECT ON public.cities        TO anon, authenticated;
GRANT SELECT ON public.neighborhoods TO anon, authenticated;

-- Seeds (CEMAC home market + neighbors; admin extends in console).
INSERT INTO public.countries (code, name, currency_code, is_enabled) VALUES
  ('CM','Cameroon','XAF',TRUE),('GA','Gabon','XAF',TRUE),('GQ','Equatorial Guinea','XAF',TRUE),
  ('TD','Chad','XAF',TRUE),('CF','Central African Republic','XAF',TRUE),('CG','Congo','XAF',TRUE),
  ('NG','Nigeria','NGN',TRUE),('SN','Senegal','XOF',TRUE),('CI','Côte d''Ivoire','XOF',TRUE),
  ('GH','Ghana','GHS',TRUE)
ON CONFLICT (code) DO NOTHING;

-- Cities (ids stable per (country, name); coordinates approximate centers).
INSERT INTO public.cities (country_code, name, is_enabled, lat, lng) VALUES
  ('CM','Douala',TRUE,4.0511,9.7679),('CM','Yaoundé',TRUE,3.8480,11.5021),
  ('CM','Bafoussam',TRUE,5.4778,10.4176),('CM','Bamenda',TRUE,5.9631,10.1591),
  ('CM','Garoua',TRUE,9.3014,13.3973),('CM','Kribi',TRUE,2.9407,9.9109),
  ('CM','Limbe',TRUE,4.0072,9.2125),
  ('GA','Libreville',TRUE,0.4162,9.4673),
  ('NG','Lagos',TRUE,6.5244,3.3792),('NG','Abuja',TRUE,9.0579,7.4951),
  ('SN','Dakar',TRUE,14.7167,-17.4677),
  ('CI','Abidjan',TRUE,5.3599,-4.0083),
  ('GH','Accra',TRUE,5.6037,-0.1870)
ON CONFLICT (country_code, name) DO NOTHING;

-- A few Douala/Yaoundé neighborhoods (admin extends).
INSERT INTO public.neighborhoods (city_id, name, is_enabled)
SELECT c.id, n.name, TRUE
FROM public.cities c
JOIN (VALUES
  ('CM','Douala','Akwa'),('CM','Douala','Bonanjo'),('CM','Douala','Deïdo'),
  ('CM','Douala','Bonapriso'),('CM','Douala','Logbessou'),
  ('CM','Yaoundé','Bastos'),('CM','Yaoundé','Mvan'),('CM','Yaoundé','Nkolbisson'),
  ('CM','Yaoundé','Mendong'),('CM','Yaoundé','Odza')
) AS n(country_code, city, name)
  ON c.country_code = n.country_code AND c.name = n.city
ON CONFLICT (city_id, name) DO NOTHING;


------------------------------------------------------------------------------
-- SOURCE: 20260920_multi_currency.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft — Supabase Migration: Multi-Currency System (Phase 1)
-- XAF remains the base/default currency. All existing ledger data
-- is backfilled to XAF (reversible — see _reverse migration).
-- Money is INTEGER MINOR UNITS (BIGINT) or NUMERIC(24,10); never floats.
-- Run: npx supabase db push
-- ============================================================

-- ════════════════════════════════════════════════════════════
-- SECTION 1 — CURRENCIES CATALOG
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.currencies (
  code                    TEXT PRIMARY KEY,            -- ISO 4217
  name                    TEXT NOT NULL,
  symbol                  TEXT,
  decimal_places          INTEGER NOT NULL DEFAULT 0 CHECK (decimal_places BETWEEN 0 AND 6),
  is_active               BOOLEAN NOT NULL DEFAULT TRUE,
  is_base                 BOOLEAN NOT NULL DEFAULT FALSE,   -- XAF = true, exactly one
  is_selectable_by_users  BOOLEAN NOT NULL DEFAULT TRUE,
  allowed_countries       TEXT[] NOT NULL DEFAULT '{}',
  display_order           INTEGER NOT NULL DEFAULT 0,
  icon                    TEXT,                            -- emoji flag / icon
  updated_by              TEXT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ════════════════════════════════════════════════════════════
-- SECTION 2 — EXCHANGE RATES + APPEND-ONLY HISTORY
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.exchange_rates (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  base_code            TEXT NOT NULL REFERENCES public.currencies(code),
  quote_code           TEXT NOT NULL REFERENCES public.currencies(code),
  rate                 NUMERIC(24,10) NOT NULL CHECK (rate > 0),
  source               TEXT NOT NULL DEFAULT 'manual',     -- provider id, 'BEAC_PEG', or admin key
  fetched_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_manual_override   BOOLEAN NOT NULL DEFAULT FALSE,
  override_by          TEXT,
  expires_at           TIMESTAMPTZ,                        -- NULL = never
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (base_code, quote_code),
  CHECK (base_code <> quote_code)
);
CREATE INDEX IF NOT EXISTS idx_exchange_rates_base   ON public.exchange_rates(base_code);
CREATE INDEX IF NOT EXISTS idx_exchange_rates_fetched ON public.exchange_rates(fetched_at DESC);

-- Append-only log of every rate change (old, new, source, who/what changed it).
CREATE TABLE IF NOT EXISTS public.exchange_rate_history (
  id          BIGSERIAL PRIMARY KEY,
  base_code   TEXT NOT NULL REFERENCES public.currencies(code),
  quote_code  TEXT NOT NULL REFERENCES public.currencies(code),
  old_rate    NUMERIC(24,10),
  new_rate    NUMERIC(24,10) NOT NULL,
  source      TEXT NOT NULL,
  reason      TEXT,
  changed_by  TEXT NOT NULL DEFAULT 'system',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rate_history_pair ON public.exchange_rate_history(base_code, quote_code, created_at DESC);

-- Trigger: every INSERT/rate-change is mirrored into the history log.
-- `changed_by`/`reason` come from `set_config('app.actor_id'|'app.change_reason', ...)`
-- set by the writing server code; defaults to 'system' when absent.
CREATE OR REPLACE FUNCTION public.log_exchange_rate_change()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor  TEXT := NULLIF(current_setting('app.actor_id', true), '');
  v_reason TEXT := NULLIF(current_setting('app.change_reason', true), '');
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.exchange_rate_history(base_code, quote_code, old_rate, new_rate, source, reason, changed_by)
    VALUES (NEW.base_code, NEW.quote_code, NULL, NEW.rate, NEW.source, COALESCE(v_reason, 'refresh'), COALESCE(v_actor, 'system'));
    RETURN NEW;
  END IF;

  IF OLD.rate IS DISTINCT FROM NEW.rate OR OLD.is_manual_override IS DISTINCT FROM NEW.is_manual_override THEN
    INSERT INTO public.exchange_rate_history(base_code, quote_code, old_rate, new_rate, source, reason, changed_by)
    VALUES (NEW.base_code, NEW.quote_code, OLD.rate, NEW.rate, NEW.source, COALESCE(v_reason, 'update'), COALESCE(v_actor, 'system'));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_exchange_rates_audit ON public.exchange_rates;
CREATE TRIGGER trg_exchange_rates_audit
  AFTER INSERT OR UPDATE ON public.exchange_rates
  FOR EACH ROW EXECUTE FUNCTION public.log_exchange_rate_change();

-- ════════════════════════════════════════════════════════════
-- SECTION 3 — FX MARGINS (spread / fixed fee / min-max per pair)
-- Row with base_code IS NULL AND quote_code IS NULL = GLOBAL DEFAULT.
-- customer rate = market rate adjusted by margin (spread % + fixed fee).
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.fx_margins (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  base_code         TEXT REFERENCES public.currencies(code),   -- NULL = default
  quote_code        TEXT REFERENCES public.currencies(code),
  spread_percent    NUMERIC(10,6) NOT NULL DEFAULT 0 CHECK (spread_percent >= 0),
  fixed_fee_minor   BIGINT NOT NULL DEFAULT 0 CHECK (fixed_fee_minor >= 0),
  min_quote_minor   BIGINT CHECK (min_quote_minor IS NULL OR min_quote_minor >= 0),
  max_quote_minor   BIGINT CHECK (max_quote_minor IS NULL OR max_quote_minor >= 0),
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((base_code IS NULL AND quote_code IS NULL) OR (base_code IS NOT NULL AND quote_code IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_fx_margins_pair
  ON public.fx_margins (COALESCE(base_code,''), COALESCE(quote_code,''));

-- ════════════════════════════════════════════════════════════
-- SECTION 4 — COUNTRY → CURRENCY MAP
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.country_currency_map (
  country_code      CHAR(2) PRIMARY KEY,
  country_name      TEXT NOT NULL,
  default_currency  TEXT NOT NULL REFERENCES public.currencies(code),
  is_supported      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ════════════════════════════════════════════════════════════
-- SECTION 5 — USER CURRENCY PREFERENCES
-- Server-written (Next API + rate-engine caller). `user_id` = Firebase UID.
-- Supabase mirrors the Firestore authoritative `users/{uid}/currency` doc.
-- ════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.user_currency_preferences (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            TEXT NOT NULL,
  display_currency   TEXT NOT NULL DEFAULT 'XAF' REFERENCES public.currencies(code),
  detected_country   CHAR(2),
  detected_at        TIMESTAMPTZ,
  selected_manually  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id)
);
CREATE INDEX IF NOT EXISTS idx_user_prefs_currency ON public.user_currency_preferences(display_currency);

-- ════════════════════════════════════════════════════════════
-- SECTION 6 — WALLET COLUMNS + PER-CURRENCY BALANCES
-- One wallet per user per currency lives in the normalized
-- `wallet_balances` table (mirrors Firestore wallets/{uid}/balances/*).
-- The legacy XAF balance columns are untouched (ledger immutability).
-- ════════════════════════════════════════════════════════════
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'wallets') THEN
    ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS currency_code TEXT NOT NULL DEFAULT 'XAF';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'wallet_transactions') THEN
    ALTER TABLE public.wallet_transactions ADD COLUMN IF NOT EXISTS currency_code TEXT NOT NULL DEFAULT 'XAF';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'payments') THEN
    ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS currency_code TEXT NOT NULL DEFAULT 'XAF';
  END IF;
END $$;

-- FKs to currencies.code are added LATER (see "SECTION 8b") because the
-- currency seed must run first — existing rows default to 'XAF'.

CREATE TABLE IF NOT EXISTS public.wallet_balances (
  id                      UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  wallet_ref              TEXT NOT NULL,          -- wallet key (Firebase UID / wallet id)
  wallet_id               UUID REFERENCES public.wallets(id) ON DELETE CASCADE,
  user_id                 TEXT,                   -- Firebase UID
  currency_code           TEXT NOT NULL REFERENCES public.currencies(code),
  balance_minor           BIGINT NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
  total_credited_minor    BIGINT NOT NULL DEFAULT 0 CHECK (total_credited_minor >= 0),
  total_debited_minor     BIGINT NOT NULL DEFAULT 0 CHECK (total_debited_minor >= 0),
  is_frozen               BOOLEAN NOT NULL DEFAULT FALSE,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (wallet_ref, currency_code)
);
CREATE INDEX IF NOT EXISTS idx_wallet_balances_user     ON public.wallet_balances(user_id);
CREATE INDEX IF NOT EXISTS idx_wallet_balances_currency ON public.wallet_balances(currency_code);

-- Backfill: existing wallets are XAF. Mirror only — NEVER UPDATE existing
-- ledger rows. Both legacy wallet shapes are handled (Horizon `uid/balance_xaf`
-- and migration-001 `user_id/balance`). Reversible: drop `wallet_balances`
-- and the added columns; source balances are untouched.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'wallets')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'wallets' AND column_name = 'balance_xaf') THEN
    INSERT INTO public.wallet_balances (wallet_ref, wallet_id, user_id, currency_code, balance_minor, total_credited_minor, total_debited_minor)
    SELECT w.uid, w.id, w.uid, 'XAF',
           COALESCE(w.balance_xaf, 0), COALESCE(w.total_credited, 0), COALESCE(w.total_debited, 0)
    FROM public.wallets w
    ON CONFLICT (wallet_ref, currency_code) DO NOTHING;
  ELSIF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'wallets')
        AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'wallets' AND column_name = 'balance') THEN
    INSERT INTO public.wallet_balances (wallet_ref, wallet_id, user_id, currency_code, balance_minor, total_credited_minor, total_debited_minor)
    SELECT w.user_id::TEXT, w.id, w.user_id::TEXT, 'XAF',
           COALESCE(ROUND(w.balance)::BIGINT, 0), 0, 0
    FROM public.wallets w
    ON CONFLICT (wallet_ref, currency_code) DO NOTHING;
  END IF;
END $$;

-- ════════════════════════════════════════════════════════════
-- SECTION 7 — ROW LEVEL SECURITY (defense-in-depth; service role bypasses)
-- ════════════════════════════════════════════════════════════
ALTER TABLE public.currencies               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exchange_rates           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exchange_rate_history    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fx_margins               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.country_currency_map     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_currency_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_balances          ENABLE ROW LEVEL SECURITY;

-- Public catalog — readable by everyone (drives the rate calculator + selector).
CREATE POLICY "currencies: public read"        ON public.currencies        FOR SELECT USING (TRUE);
CREATE POLICY "currencies: admin write"        ON public.currencies        FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- Public rates — readable by everyone; writes via admin API or rate engine (service role).
CREATE POLICY "rates: public read"             ON public.exchange_rates    FOR SELECT USING (TRUE);
CREATE POLICY "rates: admin write"             ON public.exchange_rates    FOR ALL USING (is_admin() OR has_permission('rates:override')) WITH CHECK (is_admin() OR has_permission('rates:override'));

-- Append-only history — readable by finance; client writes forbidden (trigger is SECURITY DEFINER).
CREATE POLICY "rate_history: finance read"     ON public.exchange_rate_history FOR SELECT USING (is_admin() OR is_finance_role() OR has_permission('currencies:view'));
CREATE POLICY "rate_history: no client insert" ON public.exchange_rate_history FOR INSERT WITH CHECK (FALSE);
CREATE POLICY "rate_history: no update"        ON public.exchange_rate_history FOR UPDATE USING (FALSE);
CREATE POLICY "rate_history: no delete"        ON public.exchange_rate_history FOR DELETE USING (FALSE);

-- FX margins — finance only.
CREATE POLICY "fx_margins: finance read"       ON public.fx_margins        FOR SELECT USING (is_admin() OR is_finance_role());
CREATE POLICY "fx_margins: manage write"       ON public.fx_margins        FOR ALL USING (is_admin() OR has_permission('fx_margins:manage')) WITH CHECK (is_admin() OR has_permission('fx_margins:manage'));

-- Country map — public read, admin write.
CREATE POLICY "country_map: public read"       ON public.country_currency_map FOR SELECT USING (TRUE);
CREATE POLICY "country_map: admin write"       ON public.country_currency_map FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- Preferences — server-driven (Next API with service role). No direct client writes.
CREATE POLICY "prefs: finance read"            ON public.user_currency_preferences FOR SELECT USING (is_admin() OR is_finance_role());
CREATE POLICY "prefs: admin write"             ON public.user_currency_preferences FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- Per-currency balances — finance read, admin write.
CREATE POLICY "wallet_balances: finance read"  ON public.wallet_balances    FOR SELECT USING (is_admin() OR is_finance_role());
CREATE POLICY "wallet_balances: admin write"   ON public.wallet_balances    FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- ════════════════════════════════════════════════════════════
-- SECTION 8 — SEED DATA
-- Actor/reason tags so the audit trigger attributes these rows to the seed
-- (the rate engine's own writes default to actor 'system' / reason 'refresh').
-- ════════════════════════════════════════════════════════════
SELECT set_config('app.actor_id', 'seed', true);
SELECT set_config('app.change_reason', 'seed', true);
INSERT INTO public.currencies (code, name, symbol, decimal_places, is_active, is_base, is_selectable_by_users, allowed_countries, display_order, icon, updated_by) VALUES
  ('XAF','Central African CFA Franc','FCFA',0,TRUE,TRUE,TRUE,'{CM,GA,GQ,TD,CF,CG}',0,'🇨🇲','seed'),
  ('XOF','West African CFA Franc','FCFA',0,TRUE,FALSE,TRUE,'{SN,BF,CI,ML,NE,TG,BJ,GW}',1,'🌍','seed'),
  ('EUR','Euro','€',2,TRUE,FALSE,TRUE,'{FR,DE,ES,IT,BE,PT,NL,BE,LU,GR,AT,FI,IE}',2,'🇪🇺','seed'),
  ('USD','US Dollar','$',2,TRUE,FALSE,TRUE,'{US}',3,'🇺🇸','seed'),
  ('GBP','British Pound','£',2,TRUE,FALSE,TRUE,'{GB}',4,'🇬🇧','seed'),
  ('NGN','Nigerian Naira','₦',2,TRUE,FALSE,TRUE,'{NG}',5,'🇳🇬','seed'),
  ('GHS','Ghanaian Cedi','GH₵',2,TRUE,FALSE,TRUE,'{GH}',6,'🇬🇭','seed'),
  ('KES','Kenyan Shilling','KSh',2,TRUE,FALSE,TRUE,'{KE}',7,'🇰🇪','seed'),
  ('ZAR','South African Rand','R',2,TRUE,FALSE,TRUE,'{ZA}',8,'🇿🇦','seed'),
  ('CAD','Canadian Dollar','CA$',2,TRUE,FALSE,TRUE,'{CA}',9,'🇨🇦','seed'),
  ('CNY','Chinese Yuan','¥',2,TRUE,FALSE,TRUE,'{CN}',10,'🇨🇳','seed'),
  ('JPY','Japanese Yen','¥',0,TRUE,FALSE,TRUE,'{JP}',11,'🇯🇵','seed'),
  ('AED','UAE Dirham','د.إ',2,TRUE,FALSE,TRUE,'{AE}',12,'🇦🇪','seed'),
  ('SAR','Saudi Riyal','﷼',2,TRUE,FALSE,TRUE,'{SA}',13,'🇸🇦','seed'),
  ('MAD','Moroccan Dirham','MAD',2,TRUE,FALSE,TRUE,'{MA}',14,'🇲🇦','seed'),
  ('CHF','Swiss Franc','CHF',2,TRUE,FALSE,TRUE,'{CH}',15,'🇨🇭','seed'),
  ('INR','Indian Rupee','₹',2,TRUE,FALSE,TRUE,'{IN}',16,'🇮🇳','seed')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name, symbol = EXCLUDED.symbol, decimal_places = EXCLUDED.decimal_places,
  allowed_countries = EXCLUDED.allowed_countries, icon = EXCLUDED.icon,
  updated_at = NOW();

-- Fixed BEAC pegs: XAF and XOF are fixed at 1 EUR = 655.957 (never market-driven).
-- Cross rates to other currencies are derived through EUR by the rate engine.
INSERT INTO public.exchange_rates (base_code, quote_code, rate, source, fetched_at, is_manual_override, override_by, expires_at) VALUES
  ('EUR','XAF',655.957,'BEAC_PEG',NOW(),TRUE,'system',NULL),
  ('XAF','EUR',0.0015245284,'BEAC_PEG',NOW(),TRUE,'system',NULL),
  ('EUR','XOF',655.957,'BEAC_PEG',NOW(),TRUE,'system',NULL),
  ('XOF','EUR',0.0015245284,'BEAC_PEG',NOW(),TRUE,'system',NULL),
  ('XAF','XOF',1,'UEMOA_BEAC_PEG',NOW(),TRUE,'system',NULL),
  ('XOF','XAF',1,'UEMOA_BEAC_PEG',NOW(),TRUE,'system',NULL)
ON CONFLICT (base_code, quote_code) DO UPDATE SET
  rate = EXCLUDED.rate, source = EXCLUDED.source, fetched_at = NOW(),
  is_manual_override = TRUE, override_by = 'system', expires_at = NULL;

-- Global default margin (no spread, no fixed fee).
INSERT INTO public.fx_margins (base_code, quote_code, spread_percent, fixed_fee_minor, min_quote_minor, max_quote_minor, updated_by)
VALUES (NULL, NULL, 0, 0, NULL, NULL, 'seed')
ON CONFLICT (COALESCE(base_code,''), COALESCE(quote_code,'')) DO NOTHING;

-- Country → currency map (CM supported; everything else = convenience pricing only).
INSERT INTO public.country_currency_map (country_code, country_name, default_currency, is_supported) VALUES
  ('CM','Cameroon','XAF',TRUE),
  ('GA','Gabon','XAF',FALSE),('GQ','Equatorial Guinea','XAF',FALSE),('TD','Chad','XAF',FALSE),
  ('CF','Central African Republic','XAF',FALSE),('CG','Congo','XAF',FALSE),
  ('SN','Senegal','XOF',FALSE),('BF','Burkina Faso','XOF',FALSE),('CI','Côte d''Ivoire','XOF',FALSE),
  ('ML','Mali','XOF',FALSE),('NE','Niger','XOF',FALSE),('TG','Togo','XOF',FALSE),('BJ','Benin','XOF',FALSE),
  ('US','United States','USD',FALSE),('GB','United Kingdom','GBP',FALSE),
  ('FR','France','EUR',FALSE),('DE','Germany','EUR',FALSE),('ES','Spain','EUR',FALSE),
  ('IT','Italy','EUR',FALSE),('BE','Belgium','EUR',FALSE),('PT','Portugal','EUR',FALSE),
  ('CH','Switzerland','CHF',FALSE),('NG','Nigeria','NGN',FALSE),('GH','Ghana','GHS',FALSE),
  ('KE','Kenya','KES',FALSE),('ZA','South Africa','ZAR',FALSE),('CA','Canada','CAD',FALSE),
  ('CN','China','CNY',FALSE),('JP','Japan','JPY',FALSE),('AE','United Arab Emirates','AED',FALSE),
  ('SA','Saudi Arabia','SAR',FALSE),('MA','Morocco','MAD',FALSE),('IN','India','INR',FALSE)
ON CONFLICT (country_code) DO NOTHING;

-- FX RBAC permissions for the admin console (finance_admin = accountant/admin/superadmin).
INSERT INTO public.role_permissions (role, permission) VALUES
  ('admin','currencies:view'),('admin','currencies:manage'),('admin','rates:override'),('admin','fx_margins:manage'),
  ('superadmin','currencies:view'),('superadmin','currencies:manage'),('superadmin','rates:override'),('superadmin','fx_margins:manage'),
  ('accountant','currencies:view'),('accountant','fx_margins:manage')
ON CONFLICT (role, permission) DO NOTHING;

-- Rate-engine tuning knobs (admin-editable via /admin/currencies).
INSERT INTO public.app_settings (key, value, description) VALUES
  ('fx_pivot_currency',            '"EUR"',  'Cross-rate pivot currency'),
  ('fx_refresh_interval_seconds',  '900',    'Scheduled rate refresh interval (default 15 min)'),
  ('fx_stale_after_seconds',       '3600',   'Treat rates older than this as stale and block conversions'),
  ('fx_deviation_threshold_percent','2.0',   'Alert + reject provider updates deviating more than X%'),
  ('fx_quote_ttl_seconds',         '60',     'Signed FX quote validity window'),
  ('fx_major_pairs',               '["EUR-XAF","USD-XAF","GBP-XAF","EUR-XOF"]','Pairs refreshed every tick')
ON CONFLICT (key) DO NOTHING;

-- ════════════════════════════════════════════════════════════
-- SECTION 8b — DEFERRED FKs (must run AFTER currencies are seeded:
-- existing ledger rows default to 'XAF' and XAF must already exist)
-- ════════════════════════════════════════════════════════════
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'wallets')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_wallets_currency_code') THEN
    ALTER TABLE public.wallets ADD CONSTRAINT fk_wallets_currency_code FOREIGN KEY (currency_code) REFERENCES public.currencies(code);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'wallet_transactions')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_wallet_tx_currency_code') THEN
    ALTER TABLE public.wallet_transactions ADD CONSTRAINT fk_wallet_tx_currency_code FOREIGN KEY (currency_code) REFERENCES public.currencies(code);
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'payments')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_payments_currency_code') THEN
    ALTER TABLE public.payments ADD CONSTRAINT fk_payments_currency_code FOREIGN KEY (currency_code) REFERENCES public.currencies(code);
  END IF;
END $$;

-- ════════════════════════════════════════════════════════════
-- SECTION 9 — GRANTS (service_role keeps implicit full access)
-- ════════════════════════════════════════════════════════════
REVOKE ALL ON public.exchange_rate_history    FROM anon, authenticated;
REVOKE ALL ON public.fx_margins               FROM anon, authenticated;
REVOKE ALL ON public.user_currency_preferences FROM anon, authenticated;
REVOKE ALL ON public.wallet_balances          FROM anon, authenticated;

GRANT SELECT ON public.currencies           TO anon, authenticated;
GRANT SELECT ON public.exchange_rates       TO anon, authenticated;
GRANT SELECT ON public.country_currency_map TO anon, authenticated;


------------------------------------------------------------------------------
-- SOURCE: 20260920_otp_signup.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft — Supabase Migration: OTP signup + abuse store (Phase 1)
-- Supabase is the OTP system of record (the older Firestore otp_codes
-- used by the realtor flow is untouched). All writes service-role only.
-- Run: npx supabase db push
-- ============================================================

-- ── 1. otp_requests ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.otp_requests (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_hash           TEXT NOT NULL,
  phone_masked         TEXT NOT NULL,
  country_code         CHAR(2),                       -- for abuse analytics (never PII alone)
  channel              TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp','sms','email')),
  code_hash            TEXT NOT NULL,                    -- HMAC-SHA256, peppered; never plaintext
  purpose              TEXT NOT NULL DEFAULT 'signup',
  expires_at           TIMESTAMPTZ NOT NULL,
  attempts             INTEGER NOT NULL DEFAULT 0,
  max_attempts         INTEGER NOT NULL DEFAULT 5,
  status               TEXT NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending','verified','expired','failed','blocked')),
  provider_message_id  TEXT,
  delivery_status      TEXT,                              -- sent|delivered|read|failed (Meta ticks)
  delivery_error       TEXT,
  ip                   TEXT,
  device_id            TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_otp_phone    ON public.otp_requests (phone_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_country  ON public.otp_requests (country_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_provider ON public.otp_requests (provider_message_id);

-- ── 2. otp_blocks (phones, IPs, devices, countries) ─────────
CREATE TABLE IF NOT EXISTS public.otp_blocks (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type  TEXT NOT NULL CHECK (subject_type IN ('phone','ip','device','country')),
  subject_value TEXT NOT NULL,
  reason        TEXT NOT NULL DEFAULT '',
  blocked_until TIMESTAMPTZ NOT NULL,
  strike_count  INTEGER NOT NULL DEFAULT 1,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (subject_type, subject_value)
);

-- ── 3. signup_sessions (one row per phone, token rotates) ───
CREATE TABLE IF NOT EXISTS public.signup_sessions (
  phone        TEXT PRIMARY KEY,                          -- E.164 digits
  token_hash   TEXT NOT NULL,                             -- current step token (sha256)
  state        TEXT NOT NULL DEFAULT 'PHONE_PENDING'
               CHECK (state IN ('PHONE_PENDING','PHONE_VERIFIED','PROFILE_COMPLETE','ACTIVE')),
  profile      JSONB,                                     -- validated profile payload (pre-activation only)
  expires_at   TIMESTAMPTZ NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 4. reserved_phones (registered + deleted numbers stay taken) ──
CREATE TABLE IF NOT EXISTS public.reserved_phones (
  phone       TEXT PRIMARY KEY,                           -- E.164 digits
  reason      TEXT NOT NULL DEFAULT 'registered'
              CHECK (reason IN ('registered','deleted','blocked')),
  reserved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 5. RLS: deny-by-default, service role only ──────────────
ALTER TABLE public.otp_requests    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_blocks      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.signup_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reserved_phones ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.otp_requests    FROM anon, authenticated;
REVOKE ALL ON public.otp_blocks      FROM anon, authenticated;
REVOKE ALL ON public.signup_sessions FROM anon, authenticated;
REVOKE ALL ON public.reserved_phones FROM anon, authenticated;
-- No GRANTs, no policies: authenticated/anon see nothing. Reads that must
-- be public-adjacent (none) go through service-role API routes.

-- ── 6. Retention janitor (call from cron; pg_cron optional) ──
CREATE OR REPLACE FUNCTION public.purge_expired_otp(p_retention_days INTEGER DEFAULT 30)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_count INTEGER;
BEGIN
  DELETE FROM public.otp_requests
  WHERE created_at < NOW() - (p_retention_days || ' days')::INTERVAL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  DELETE FROM public.otp_blocks WHERE blocked_until < NOW() - INTERVAL '7 days';
  DELETE FROM public.signup_sessions WHERE expires_at < NOW() - INTERVAL '1 day';
  RETURN v_count;
END;
$$;

-- ── 7. Seeds: knobs + settings RBAC ─────────────────────────
INSERT INTO public.app_settings (key, value, description) VALUES
  ('otp_length',               '6',     'OTP digits'),
  ('otp_expiry_minutes',       '5',     'Code TTL'),
  ('otp_resend_cooldown_sec',  '60',    'Resend countdown'),
  ('otp_max_attempts',         '5',     'Wrong entries before the code dies'),
  ('otp_max_sends_10m',        '3',     'Sends per phone per 10 minutes'),
  ('otp_max_device_sends_10m', '10',    'Sends per device per 10 minutes'),
  ('otp_require_integrity',    'false', 'Require Play Integrity / App Attest on mobile sends'),
  ('otp_block_hours',          '[1,6,24]','Escalation ladder for repeat offenders'),
  ('otp_allowed_countries',    '["CM","GA","GQ","TD","CF","CG","NG","SN","CI","GH","BJ","TG","ML","BF","NE"]', 'Country allowlist (calling codes mapped in code)'),
  ('otp_channel_priority',     '["whatsapp","sms","email"]', 'Fallback order'),
  ('otp_template_en',          '"eatalyft_otp"', 'Meta auth template (EN)'),
  ('otp_template_fr',          '"eatalyft_otp_fr"', 'Meta auth template (FR)'),
  ('otp_daily_spend_cap',      '500',   'Max Meta sends per day before alert+pause'),
  ('otp_cost_per_send',        '0.03',  'Blended unit cost (USD) for spend estimates'),
  ('otp_whitelist_phones',     '[]',    'E.164 digits exempt from per-phone flood blocks (test numbers)'),
  ('otp_disposable_prefixes',  '[]',    'Blocked virtual/disposable number prefixes')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role, permission) VALUES
  ('admin','otp:view'),('admin','otp:manage'),
  ('superadmin','otp:view'),('superadmin','otp:manage'),
  ('accountant','otp:view')
ON CONFLICT (role, permission) DO NOTHING;


------------------------------------------------------------------------------
-- SOURCE: 20260921_notifications.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft — Supabase Migration: Notifications mirror (Phase 1)
-- Firestore is AUTHORITATIVE for notification data. These tables are a
-- best-effort analytics/delivery mirror written by the server only
-- (service role). RLS: users read only their own rows; no client writes.
-- Reversible — see 20260921_notifications_reverse.sql.
-- Run: npx supabase db push
-- ============================================================

-- ── Mirror of Firestore notifications/{uid}/items ──────────────────
CREATE TABLE IF NOT EXISTS public.notifications_mirror (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       TEXT NOT NULL,
  event         TEXT NOT NULL,
  category      TEXT NOT NULL DEFAULT 'system',
  priority      TEXT NOT NULL DEFAULT 'normal'
                CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  title         TEXT NOT NULL DEFAULT '',
  body          TEXT NOT NULL DEFAULT '',
  deep_link     TEXT NOT NULL DEFAULT '',
  read_at       TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_mirror_user
  ON public.notifications_mirror (user_id, created_at DESC);

-- ── Mirror of Firestore notification_deliveries ─────────────────────
CREATE TABLE IF NOT EXISTS public.notification_deliveries_mirror (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         TEXT NOT NULL,
  notification_id TEXT,
  event           TEXT NOT NULL,
  channel         TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'queued'
                  CHECK (status IN ('queued', 'sent', 'delivered', 'failed', 'dead')),
  provider_id     TEXT,
  error           TEXT,
  attempts        INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_deliveries_mirror_user
  ON public.notification_deliveries_mirror (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deliveries_mirror_status
  ON public.notification_deliveries_mirror (status, created_at DESC);

-- ── RLS: own-rows read; server-only writes ──────────────────────────
ALTER TABLE public.notifications_mirror ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_deliveries_mirror ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own notifications read" ON public.notifications_mirror;
CREATE POLICY "own notifications read" ON public.notifications_mirror
  FOR SELECT TO authenticated
  USING (user_id = (auth.jwt() ->> 'uid'));

DROP POLICY IF EXISTS "own deliveries read" ON public.notification_deliveries_mirror;
CREATE POLICY "own deliveries read" ON public.notification_deliveries_mirror
  FOR SELECT TO authenticated
  USING (user_id = (auth.jwt() ->> 'uid'));

-- NOTE: realtime.send() broadcast is used server-side for PWA fan-out;
-- no realtime publication is required for these mirror tables.


------------------------------------------------------------------------------
-- SOURCE: 20260922_listings_phase4.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft — Supabase Migration: Listings Phase 4
-- reviews (post-interaction only, moderated), inquiry replies, saves,
-- saved searches, contact-event log, listing rating aggregates.
-- RLS: public reads live/approved rows; all writes service-role (API).
-- Reversible — see 20260922_listings_phase4_reverse.sql.
-- Run: npx supabase db push
-- ============================================================

-- ── 1. reviews (approved-only public read; eligibility enforced in API) ──
CREATE TABLE IF NOT EXISTS public.listing_reviews (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id   UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_uid     TEXT NOT NULL,
  stars        SMALLINT NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment      TEXT NOT NULL DEFAULT '' CHECK (char_length(comment) <= 1000),
  viewing_id   UUID REFERENCES public.listing_viewings(id) ON DELETE SET NULL,
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','approved','rejected')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (listing_id, user_uid)
);
CREATE INDEX IF NOT EXISTS idx_reviews_listing ON public.listing_reviews (listing_id, status, created_at DESC);

-- ── 2. inquiry replies (realtor ↔ inquirer thread) ───────────────────────
CREATE TABLE IF NOT EXISTS public.listing_inquiry_replies (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  inquiry_id  UUID NOT NULL REFERENCES public.listing_inquiries(id) ON DELETE CASCADE,
  author_uid  TEXT NOT NULL,
  message     TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_replies_inquiry ON public.listing_inquiry_replies (inquiry_id, created_at);

-- ── 3. saves (follow a listing → price-drop + live pings) ───────────────
CREATE TABLE IF NOT EXISTS public.listing_saves (
  user_uid   TEXT NOT NULL,
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_uid, listing_id)
);
CREATE INDEX IF NOT EXISTS idx_saves_listing ON public.listing_saves (listing_id);

-- ── 4. saved searches (city/country/kind match on approve → listing.live) ─
CREATE TABLE IF NOT EXISTS public.saved_searches (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_uid         TEXT NOT NULL,
  country_code     TEXT NOT NULL,
  city_name        TEXT NOT NULL DEFAULT '',
  kind             TEXT NOT NULL DEFAULT '',
  max_price_minor  BIGINT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_searches_scope ON public.saved_searches (country_code, city_name);

-- ── 5. contact-event log (realtor analytics; ip hashed) ──────────────────
CREATE TABLE IF NOT EXISTS public.listing_contact_events (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_uid    TEXT NOT NULL,
  ip_hash     TEXT NOT NULL DEFAULT '',
  channel     TEXT NOT NULL CHECK (channel IN ('whatsapp','call','reveal')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_contact_listing ON public.listing_contact_events (listing_id, created_at DESC);

-- ── 6. rating aggregates on listings (updated on review approve) ─────────
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS rating_avg   NUMERIC(3,2) NOT NULL DEFAULT 0;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS rating_count INTEGER NOT NULL DEFAULT 0;

-- ── 7. review reports reuse the abuse queue ──────────────────────────────
ALTER TABLE public.listing_reports ADD COLUMN IF NOT EXISTS review_id UUID REFERENCES public.listing_reviews(id) ON DELETE CASCADE;

-- ── RLS ──────────────────────────────────────────────────────────────────
ALTER TABLE public.listing_reviews         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_inquiry_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_saves           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_searches          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_contact_events  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reviews: public approved read" ON public.listing_reviews
  FOR SELECT USING (status = 'approved');

REVOKE ALL ON public.listing_reviews         FROM anon, authenticated;
REVOKE ALL ON public.listing_inquiry_replies FROM anon, authenticated;
REVOKE ALL ON public.listing_saves           FROM anon, authenticated;
REVOKE ALL ON public.saved_searches          FROM anon, authenticated;
REVOKE ALL ON public.listing_contact_events  FROM anon, authenticated;
GRANT SELECT ON public.listing_reviews TO anon, authenticated;

-- ── Seeds: photo cap + contact country kill-switch ───────────────────────
INSERT INTO public.app_settings (key, value, description) VALUES
  ('listing_photo_cap', '20', 'Max photos per listing (wizard + API enforced)'),
  ('contact_countries_disabled', '[]', 'Country codes where direct realtor contact is disabled')
ON CONFLICT (key) DO NOTHING;


------------------------------------------------------------------------------
-- SOURCE: 20260923_notify_admin.sql (byte-true)
------------------------------------------------------------------------------

-- ============================================================
-- EataLyft — Supabase Migration: notification sounds bucket (Phase 6)
-- Public read (clients stream alert sounds), service-role writes only.
-- Reversible — see 20260923_notify_admin_reverse.sql.
-- Run: npx supabase db push
-- ============================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('notification-sounds','notification-sounds',true,524288,ARRAY['audio/mpeg','audio/wav','audio/ogg'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS eal_notify_sounds_select ON storage.objects;
CREATE POLICY eal_notify_sounds_select ON storage.objects
  FOR SELECT USING (bucket_id = 'notification-sounds');


------------------------------------------------------------------------------
-- SOURCE: 20261000_google_apple_provider_columns.sql (byte-true)
------------------------------------------------------------------------------

-- 32_google_apple_provider_columns.sql
-- (fresh-start delta for new project; safe to run once on empty DB, idempotent)
-- Google/Apple sign-in is enabled for every role EXCEPT: admin, ledger, dispatch.
-- Everything here is additive; it never touches old-project data.
--
-- NOTE: this file replays on the NEW project only. The old database is NOT
-- run against; nothing below executes anywhere without explicit user go-ahead.

begin;

-- ── 1. Provider identity columns per role ────────────────────────────────
alter table public.profiles
  add column if not exists google_uid  text,
  add column if not exists apple_uid   text;

-- Roles allowed to use provider sign-in (admin/ledger/dispatch excluded).
-- Mirrors the role names already enforced by existing role RLS/frontend.
do $$
begin
  if exists (select 1 from information_schema.columns
                   where table_schema='public' and table_name='profiles'
                     and column_name='role') then
    -- All role values seen in practice: attendee, seller, driver,
    -- agent, vendor, handyman, nanny, and admin/ledger/dispatch (excluded).
    -- provider sign-in is gated in app code; a defensive DB guard:
    create or replace function public.provider_signin_allowed(p_role text)
    returns boolean language sql immutable as $$
      select p_role is null
          or p_role not in ('admin','ledger','dispatch');
    $$;
  end if;
end $$;

-- Indexes for provider-identity lookups (used at sign-in to sync to profiles).
create index if not exists idx_profiles_google_uid on public.profiles(google_uid) where google_uid is not null;
create index if not exists idx_profiles_apple_uid  on public.profiles(apple_uid)  where apple_uid  is not null;

-- ── 2. RLS tightening so provider columns are only readable by owners/roles ──
do $$ begin
  if exists (select 1 from pg_policies
             where schemaname='public' and tablename='profiles'
               and policyname='profiles_select_own') then
    raise notice 'profiles_select_own exists; leaving as-is (provider cols are own-only anyway)';
  end if;
end $$;

commit;


------------------------------------------------------------------------------
-- SOURCE: 20261001_integration_status.sql (byte-true)
------------------------------------------------------------------------------

-- 33_integration_status.sql
-- (fresh-start delta for new project; idempotent, additive, never runs on old DB)
-- Phase 5: env-driven, runtime-visible integration/feature status.
-- Nothing below executes anywhere without explicit user go-ahead.

begin;

create table if not exists public.integration_status (
  id             bigint generated always as identity primary key,
  integration    text not null unique,
  status         text not null default 'disabled',   -- enabled | disabled | degraded
  requires       text[] not null default '{}',       -- env keys that gate it
  last_probed_at timestamptz,
  updated_at     timestamptz not null default now()
);

comment on table public.integration_status is
  'Runtime status of each feature/env-gated integration (Phase 5).';

alter table public.integration_status enable row level security;

-- Owners + superadmin read; service-role writes; admins (non-cash) update.
drop policy if exists integration_status_select on public.integration_status;
create policy integration_status_select on public.integration_status
  for select to authenticated
  using ( public.is_admin(auth.uid())
       or public.is_superadmin(auth.uid())
       or auth.uid() = (select id from public.profiles p
                          where p.id = auth.uid()) );

drop policy if exists integration_status_update on public.integration_status;
create policy integration_status_update on public.integration_status
  for update to authenticated
  using ( public.is_admin(auth.uid()) or public.is_superadmin(auth.uid()) )
  with check ( public.is_admin(auth.uid()) or public.is_superadmin(auth.uid()) );

-- Seed a fixed, known baseline (env-to-toggle wiring lives in app code, not here).
insert into public.integration_status (integration, status, requires) values
  ('google_signin', 'disabled', array['NEXT_PUBLIC_FIREBASE_API_KEY']),
  ('apple_signin',  'disabled', array['NEXT_PUBLIC_FIREBASE_API_KEY','NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN'])
on conflict (integration) do nothing;

commit;

