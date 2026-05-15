-- ============================================================
-- EataLyft — Replit PostgreSQL Schema
-- Adapted from supabase/migrations/001_schema.sql
-- Removed auth.users dependency (Supabase-specific)
-- ============================================================

-- ── Enums ──────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM (
    'customer','driver','agent','handyman','nanny','cleaner',
    'hotel','vendor','agency','creator','dispatch','accountant',
    'admin','superadmin'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE account_status AS ENUM ('active','pending','suspended','incomplete');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE tx_type AS ENUM ('credit','debit');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE service_type AS ENUM ('ride','food','parcel','handyman','nanny','bus','hotel');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── Core profiles ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.profiles (
  id               TEXT PRIMARY KEY,
  email            TEXT NOT NULL,
  role             user_role NOT NULL DEFAULT 'customer',
  display_name     TEXT,
  first_name       TEXT,
  last_name        TEXT,
  phone            TEXT,
  photo_url        TEXT,
  status           account_status NOT NULL DEFAULT 'pending',
  created_by_admin BOOLEAN DEFAULT FALSE,
  firebase_uid     TEXT UNIQUE,
  public_id        TEXT UNIQUE,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_profiles_role   ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles(status);
CREATE INDEX IF NOT EXISTS idx_profiles_email  ON public.profiles(email);

-- ── Role-specific extension tables ─────────────────────────
CREATE TABLE IF NOT EXISTS public.driver_profiles (
  id              TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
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

CREATE TABLE IF NOT EXISTS public.agent_profiles (
  id               TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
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

CREATE TABLE IF NOT EXISTS public.handyman_profiles (
  id             TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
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

CREATE TABLE IF NOT EXISTS public.nanny_profiles (
  id             TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_type   TEXT DEFAULT 'childcare',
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

CREATE TABLE IF NOT EXISTS public.hotel_profiles (
  id            TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_name TEXT,
  address       TEXT,
  city          TEXT,
  latitude      NUMERIC(10,6),
  longitude     NUMERIC(10,6),
  star_rating   INT CHECK (star_rating BETWEEN 1 AND 5),
  is_verified   BOOLEAN DEFAULT FALSE,
  status        TEXT DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS public.vendor_profiles (
  id          TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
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

-- ── Wallets ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.wallets (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id    TEXT UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance    NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  points     NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  currency   TEXT NOT NULL DEFAULT 'XAF',
  status     TEXT NOT NULL DEFAULT 'active',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wallets_user ON public.wallets(user_id);

-- ── Wallet transactions ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  wallet_id   TEXT NOT NULL REFERENCES public.wallets(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount      NUMERIC(12,2) NOT NULL,
  type        tx_type NOT NULL,
  description TEXT,
  reference   TEXT,
  service     TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_wallet ON public.wallet_transactions(wallet_id);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user   ON public.wallet_transactions(user_id);

-- ── App settings ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.app_settings (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  description TEXT,
  updated_by  TEXT REFERENCES public.profiles(id),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ── Role permissions ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.role_permissions (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  role       user_role NOT NULL,
  permission TEXT NOT NULL,
  UNIQUE(role, permission)
);

-- ── Auth sessions ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.auth_sessions (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id      TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_info  TEXT,
  ip_address   TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  expires_at   TIMESTAMPTZ,
  revoked_at   TIMESTAMPTZ
);

-- ── Audit logs ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  action      TEXT NOT NULL,
  actor_id    TEXT REFERENCES public.profiles(id),
  target_id   TEXT,
  target_type TEXT,
  details     JSONB,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_actor  ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_action ON public.audit_logs(action);

-- ── Auto-updated timestamps ──────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_ts ON public.profiles;
CREATE TRIGGER trg_profiles_ts
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS trg_wallets_ts ON public.wallets;
CREATE TRIGGER trg_wallets_ts
  BEFORE UPDATE ON public.wallets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS trg_settings_ts ON public.app_settings;
CREATE TRIGGER trg_settings_ts
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── Seed: Role permissions ───────────────────────────────────
INSERT INTO public.role_permissions (role, permission) VALUES
  ('admin','create_user'),('admin','delete_user'),('admin','suspend_user'),
  ('admin','view_all_profiles'),('admin','edit_settings'),('admin','view_wallets'),
  ('admin','manage_commissions'),('admin','view_audit_logs'),('admin','send_campaigns'),
  ('superadmin','create_user'),('superadmin','delete_user'),('superadmin','suspend_user'),
  ('superadmin','view_all_profiles'),('superadmin','edit_settings'),('superadmin','view_wallets'),
  ('superadmin','manage_admins'),('superadmin','manage_commissions'),
  ('superadmin','view_audit_logs'),('superadmin','send_campaigns'),('superadmin','danger_zone'),
  ('driver','view_own_profile'),('driver','update_own_profile'),('driver','view_own_wallet'),
  ('agent','view_own_profile'),('agent','update_own_profile'),('agent','view_own_wallet'),
  ('handyman','view_own_profile'),('handyman','update_own_profile'),('handyman','view_own_wallet'),
  ('nanny','view_own_profile'),('nanny','update_own_profile'),('nanny','view_own_wallet'),
  ('cleaner','view_own_profile'),('cleaner','update_own_profile'),('cleaner','view_own_wallet'),
  ('hotel','view_own_profile'),('hotel','update_own_profile'),('hotel','view_own_wallet'),
  ('vendor','view_own_profile'),('vendor','update_own_profile'),('vendor','view_own_wallet'),
  ('creator','view_own_profile'),('creator','update_own_profile'),('creator','view_own_wallet'),
  ('customer','view_own_profile'),('customer','update_own_profile'),('customer','view_own_wallet'),
  ('customer','place_orders'),('customer','track_orders'),('customer','view_history')
ON CONFLICT (role, permission) DO NOTHING;

-- ── Seed: App settings ───────────────────────────────────────
INSERT INTO public.app_settings (key, value, description) VALUES
  ('frontend_app_name',       '"EataLyft"',          'App display name'),
  ('frontend_support_email',  '"support@eatalyft.cm"','Support contact email'),
  ('frontend_currency',       '"XAF"',               'Default currency code'),
  ('frontend_country_code',   '"+237"',              'Default country dial code'),
  ('frontend_app_version',    '"2.0.4"',             'Current app version string'),
  ('maintenance_enabled', 'false', 'Put platform in maintenance mode'),
  ('maintenance_message', '"Platform undergoing scheduled maintenance. Back shortly."','Maintenance banner message'),
  ('launch_enabled',  'false', 'Show launch countdown page'),
  ('launch_title',    '"EataLyft is Launching"', 'Countdown page headline'),
  ('launch_subtitle', '"Get ready for the future of mobility in Cameroon."','Countdown page sub-headline'),
  ('tax_enabled', 'false', 'Apply VAT/tax to order totals'),
  ('tax_rate',    '19.25', 'Tax percentage (Cameroon VAT)'),
  ('finance_payout_fee_percent', '2.5', 'Fee charged on each payout request (%)'),
  ('finance_min_payout_amount',  '1000', 'Minimum payout request in XAF'),
  ('wallet_min_topup',      '500',     'Minimum wallet top-up amount (XAF)'),
  ('loyalty_points_name',   '"Stars"', 'Display name for loyalty points'),
  ('loyalty_accrual_rate',  '1',       'Stars earned per 100 XAF spent'),
  ('loyalty_redemption_rate','100',    'Stars required to redeem 1 XAF'),
  ('loyalty_min_redemption','100',     'Minimum stars to trigger a redemption'),
  ('referral_bonus',        '250',     'Wallet credit for successful referral (XAF)'),
  ('commission_ride',     '{"percentage":25,"fixedFee":0,"active":true}', 'Ride-hailing commission split'),
  ('commission_food',     '{"percentage":25,"fixedFee":0,"active":true}', 'Food delivery commission split'),
  ('commission_parcel',   '{"percentage":25,"fixedFee":0,"active":true}', 'Parcel delivery commission split'),
  ('commission_handyman', '{"percentage":5,"fixedFee":0,"active":true}',  'Handyman commission split'),
  ('commission_nanny',    '{"percentage":5,"fixedFee":0,"active":true}',  'Nanny/care commission split'),
  ('commission_bus',      '{"percentage":0,"fixedFee":0,"active":false}', 'Bus ticket commission split'),
  ('commission_hotel',    '{"percentage":0,"fixedFee":0,"active":false}', 'Hotel booking commission split'),
  ('rides_tiers', '[{"id":"lyftgo","name":"LyftGo","baseFare":1000,"baseKm":3,"perKmCost":200,"perMinCost":15,"minFare":600},{"id":"premium","name":"LyftGo Premium","baseFare":2500,"baseKm":2,"perKmCost":500,"perMinCost":50,"minFare":1500}]', 'Ride fare tier configuration'),
  ('parcels_base_fare',     '500',  'Parcel base fare (XAF)'),
  ('parcels_per_km_rate',   '100',  'Parcel per-km rate (XAF)'),
  ('parcels_min_fare',      '500',  'Parcel minimum fare (XAF)'),
  ('parcels_max_weight_kg', '50',   'Max parcel weight (kg)'),
  ('proximity_search_radius_km',   '5',    'Driver/agent search radius (km)'),
  ('proximity_max_candidates',     '10',   'Max partner candidates to notify'),
  ('proximity_job_timeout_seconds','90',   'Seconds before a job offer expires'),
  ('proximity_auto_assign',        'false','Auto-assign nearest partner without offer'),
  ('roles_require_approval', '["driver","agent","handyman","nanny","cleaner","hotel"]', 'Roles with status=pending after self-registration'),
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
  ('integrations_meta', '{"mailgun_domain":"mg.eatalyft.cm","whatsapp_provider":"meta_cloud_api","maps_provider":"google","storage_provider":"aws_s3","payment_gateway":"mesomb"}', 'Public integration metadata (no secrets)')
ON CONFLICT (key) DO NOTHING;

-- ── Wallet RPC ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_wallet_balance(
  p_user_id    TEXT,
  p_amount     NUMERIC,
  p_type       TEXT,
  p_description TEXT,
  p_reference  TEXT DEFAULT NULL,
  p_service    TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_wallet_id TEXT;
  v_balance   NUMERIC;
BEGIN
  SELECT id, balance
    INTO v_wallet_id, v_balance
    FROM public.wallets
   WHERE user_id = p_user_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Wallet not found for user %', p_user_id;
  END IF;

  IF p_type = 'debit' AND v_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient balance: have %, need %', v_balance, p_amount;
  END IF;

  UPDATE public.wallets
     SET balance = balance + CASE WHEN p_type = 'credit' THEN p_amount ELSE -p_amount END
   WHERE id = v_wallet_id
  RETURNING balance INTO v_balance;

  INSERT INTO public.wallet_transactions(wallet_id, user_id, amount, type, description, reference, service)
  VALUES (v_wallet_id, p_user_id, p_amount, p_type::tx_type, p_description, p_reference, p_service);

  RETURN jsonb_build_object(
    'success',     true,
    'new_balance', v_balance,
    'wallet_id',   v_wallet_id
  );
END;
$$;
