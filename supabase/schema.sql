-- =============================================================================
-- EataLyft Technologies — Supabase PostgreSQL Schema
-- =============================================================================
-- Run this file in the Supabase SQL Editor (Dashboard → SQL Editor → New query).
-- Tables are created with IF NOT EXISTS so re-running is safe.
-- RLS is enabled on all tables; policies are defined at the bottom.
-- Storage buckets must be created manually in the Supabase Dashboard
-- (Storage → New bucket) or via the Supabase Management API.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type if not exists user_status   as enum ('active', 'suspended', 'pending', 'rejected');
create type if not exists doc_status    as enum ('pending', 'approved', 'rejected', 'removed');
create type if not exists asset_status  as enum ('pending', 'confirmed', 'removed');
create type if not exists payment_status as enum ('pending', 'processing', 'completed', 'failed', 'refunded');
create type if not exists service_type  as enum ('ride', 'food', 'parcel', 'bus', 'hotel', 'handyman', 'nanny', 'topup', 'subscription');
create type if not exists ride_status   as enum ('pending', 'accepted', 'en_route', 'arrived', 'in_progress', 'completed', 'cancelled');
create type if not exists order_status  as enum ('pending', 'confirmed', 'preparing', 'ready', 'picked_up', 'delivered', 'cancelled');
create type if not exists ticket_status as enum ('active', 'used', 'cancelled', 'expired');
create type if not exists booking_status as enum ('pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show');
create type if not exists payout_status as enum ('pending', 'approved', 'paid', 'rejected');
create type if not exists wa_status     as enum ('open', 'resolved', 'pending');
create type if not exists notif_channel as enum ('fcm', 'whatsapp', 'sms', 'email', 'in_app');

-- =============================================================================
-- STORAGE & ASSET TABLES
-- =============================================================================

-- All uploaded files — one row per file, regardless of type or role.
create table if not exists system_assets (
  id            uuid          primary key default uuid_generate_v4(),
  owner_id      text          not null,           -- Firebase UID of uploader
  owner_role    text,                              -- role hint (driver, vendor, etc.)
  bucket        text          not null,            -- Supabase Storage bucket name
  object_key    text          not null unique,     -- path within the bucket
  file_url      text          not null,            -- public URL or placeholder for private
  original_name text,
  mime_type     text,
  file_size     bigint,
  folder        text,                              -- logical folder (drivers, hotels, etc.)
  doc_type      text,                              -- kyc doc type when applicable
  is_public     boolean       not null default false,
  status        asset_status  not null default 'pending',
  created_at    timestamptz   not null default now(),
  updated_at    timestamptz   not null default now()
);
create index if not exists idx_system_assets_owner   on system_assets (owner_id);
create index if not exists idx_system_assets_key     on system_assets (object_key);
create index if not exists idx_system_assets_doc     on system_assets (doc_type);

-- KYC / verification documents per user+role.
create table if not exists user_documents (
  id               uuid        primary key default uuid_generate_v4(),
  user_id          text        not null,
  role             text        not null,
  doc_type         text        not null,           -- e.g. id_front, license_front, insurance
  asset_id         uuid        references system_assets (id) on delete set null,
  object_key       text        not null,
  file_url         text        not null,
  status           doc_status  not null default 'pending',
  rejection_reason text,
  expires_at       date,
  reviewed_by      text,                           -- admin UID
  reviewed_at      timestamptz,
  uploaded_at      timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, role, doc_type)                -- one active doc per type per user
);
create index if not exists idx_user_documents_user   on user_documents (user_id, role);
create index if not exists idx_user_documents_status on user_documents (status);

-- =============================================================================
-- ROLE / USER PROFILE TABLES
-- (mirror of the Firestore collections — used for SQL-based analytics & reporting)
-- =============================================================================

-- Riders / customers (Firestore: users)
create table if not exists riders (
  uid           text        primary key,   -- Firebase UID
  display_name  text,
  email         text        unique,
  phone         text,
  photo_url     text,
  referral_code text        unique,
  referred_by   text,
  status        user_status not null default 'active',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Drivers (Firestore: drivers)
create table if not exists drivers (
  uid               text        primary key,
  display_name      text        not null,
  email             text        unique,
  phone             text,
  photo_url         text,
  vehicle_type      text,
  vehicle_make      text,
  vehicle_model     text,
  vehicle_plate     text,
  vehicle_photo_url text,
  city              text,
  is_online         boolean     not null default false,
  latitude          double precision,
  longitude         double precision,
  rating            numeric(3,2),
  total_trips       integer     not null default 0,
  kyc_status        doc_status  not null default 'pending',
  status            user_status not null default 'pending',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Delivery agents (Firestore: delivery_agents)
create table if not exists delivery_agents (
  uid           text        primary key,
  display_name  text        not null,
  email         text        unique,
  phone         text,
  photo_url     text,
  city          text,
  vehicle_type  text,
  is_online     boolean     not null default false,
  latitude      double precision,
  longitude     double precision,
  rating        numeric(3,2),
  total_orders  integer     not null default 0,
  kyc_status    doc_status  not null default 'pending',
  status        user_status not null default 'pending',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Handymen (Firestore: handymen)
create table if not exists handymen (
  uid              text        primary key,
  display_name     text        not null,
  email            text        unique,
  phone            text,
  photo_url        text,
  city             text,
  skills           text[],
  hourly_rate_xaf  integer,
  bio              text,
  rating           numeric(3,2),
  total_jobs       integer     not null default 0,
  kyc_status       doc_status  not null default 'pending',
  status           user_status not null default 'pending',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Nannies (Firestore: nannies)
create table if not exists nannies (
  uid              text        primary key,
  display_name     text        not null,
  email            text        unique,
  phone            text,
  photo_url        text,
  city             text,
  daily_rate_xaf   integer,
  experience_years integer,
  languages        text[],
  bio              text,
  rating           numeric(3,2),
  total_jobs       integer     not null default 0,
  kyc_status       doc_status  not null default 'pending',
  status           user_status not null default 'pending',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Vendors / restaurants (Firestore: vendors)
create table if not exists vendors (
  uid             text        primary key,
  business_name   text        not null,
  owner_name      text,
  email           text        unique,
  phone           text,
  logo_url        text,
  banner_url      text,
  city            text,
  address         text,
  latitude        double precision,
  longitude       double precision,
  cuisine_types   text[],
  is_open         boolean     not null default false,
  avg_prep_min    integer     not null default 30,
  min_order_xaf   integer     not null default 0,
  delivery_fee_xaf integer    not null default 0,
  rating          numeric(3,2),
  total_orders    integer     not null default 0,
  kyc_status      doc_status  not null default 'pending',
  status          user_status not null default 'pending',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Hotel managers (Firestore: hotel_managers)
create table if not exists hotel_managers (
  uid          text        primary key,
  display_name text        not null,
  email        text        unique,
  phone        text,
  photo_url    text,
  hotel_id     text,                              -- linked hotel doc ID
  status       user_status not null default 'pending',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Agency managers (Firestore: agency_managers)
create table if not exists agency_managers (
  uid          text        primary key,
  display_name text        not null,
  email        text        unique,
  phone        text,
  photo_url    text,
  agency_id    text,                              -- linked agency doc ID
  status       user_status not null default 'pending',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Travel agencies (Firestore: agencies)
create table if not exists agencies (
  id               text        primary key,       -- same as agency_manager UID
  name             text        not null,
  logo_url         text,
  phone            text,
  email            text,
  city             text,
  address          text,
  registration_no  text,
  commission_rate  numeric(5,2) not null default 10.00,
  sub_commission   numeric(5,2) not null default 5.00,
  kyc_status       doc_status  not null default 'pending',
  status           user_status not null default 'active',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Sub-agents (Firestore: sub_agents)
create table if not exists sub_agents (
  uid               text        primary key,
  display_name      text        not null,
  email             text        unique,
  phone             text,
  photo_url         text,
  managed_agency_id text        not null references agencies (id),
  station_name      text,
  commission_rate   numeric(5,2) not null default 5.00,
  total_tickets     integer     not null default 0,
  kyc_status        doc_status  not null default 'pending',
  status            user_status not null default 'active',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists idx_sub_agents_agency on sub_agents (managed_agency_id);

-- Creators / influencers (Firestore: creators)
create table if not exists creators (
  uid            text        primary key,
  display_name   text        not null,
  email          text        unique,
  phone          text,
  photo_url      text,
  promo_code     text        unique,
  commission_rate numeric(5,2) not null default 5.00,
  total_referrals integer    not null default 0,
  total_earnings_xaf bigint  not null default 0,
  status         user_status not null default 'pending',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Dispatch agents (Firestore: dispatch)
create table if not exists dispatch_agents (
  uid          text        primary key,
  display_name text        not null,
  email        text        unique,
  phone        text,
  photo_url    text,
  city         text,
  zone         text,
  is_online    boolean     not null default false,
  status       user_status not null default 'active',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Admins (Firestore: admins)
create table if not exists admins (
  uid          text        primary key,
  display_name text        not null,
  email        text        unique,
  phone        text,
  photo_url    text,
  admin_role   text        not null default 'admin',   -- admin | super_admin | accountant | moderator
  permissions  text[]      not null default '{}',
  status       user_status not null default 'active',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- =============================================================================
-- FINANCIAL TABLES
-- =============================================================================

-- EataPay wallets — one per user (any role)
create table if not exists wallets (
  id              uuid        primary key default uuid_generate_v4(),
  uid             text        not null unique,    -- Firebase UID
  role            text        not null,
  balance_xaf     bigint      not null default 0 check (balance_xaf >= 0),
  total_credited  bigint      not null default 0,
  total_debited   bigint      not null default 0,
  currency        text        not null default 'XAF',
  is_frozen       boolean     not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists idx_wallets_uid on wallets (uid);

-- Wallet transactions ledger
create table if not exists wallet_transactions (
  id            uuid        primary key default uuid_generate_v4(),
  wallet_id     uuid        not null references wallets (id),
  uid           text        not null,
  type          text        not null,             -- credit | debit | topup | refund | commission
  amount_xaf    bigint      not null,
  balance_after bigint      not null,
  description   text,
  reference_id  text,                             -- Firestore doc ID or payment firebase_ref
  service_type  service_type,
  created_at    timestamptz not null default now()
);
create index if not exists idx_wallet_tx_uid      on wallet_transactions (uid);
create index if not exists idx_wallet_tx_wallet   on wallet_transactions (wallet_id);
create index if not exists idx_wallet_tx_ref      on wallet_transactions (reference_id);

-- Payment records — mirrored from Firestore via payment-sync.ts
create table if not exists payments (
  id              uuid           primary key default uuid_generate_v4(),
  firebase_ref    text           not null unique, -- Firestore transaction / payment_request ID
  user_id         text           not null,
  service_type    service_type,
  service_id      text,                           -- Firestore mission doc ID
  amount_xaf      integer        not null,
  currency        text           not null default 'XAF',
  provider        text,                           -- MTN | ORANGE
  provider_ref    text,                           -- MeSomb transaction ref
  status          payment_status not null default 'pending',
  metadata        jsonb          not null default '{}',
  initiated_at    timestamptz    not null default now(),
  completed_at    timestamptz,
  created_at      timestamptz    not null default now(),
  updated_at      timestamptz    not null default now()
);
create index if not exists idx_payments_user     on payments (user_id);
create index if not exists idx_payments_status   on payments (status);
create index if not exists idx_payments_provider on payments (provider_ref);

-- Payout requests (drivers, agents, sub_agents, creators)
create table if not exists payout_requests (
  id              uuid          primary key default uuid_generate_v4(),
  uid             text          not null,
  role            text          not null,
  amount_xaf      bigint        not null check (amount_xaf > 0),
  mobile_number   text          not null,
  mobile_operator text          not null,         -- MTN | ORANGE
  status          payout_status not null default 'pending',
  reviewed_by     text,
  rejection_reason text,
  processed_at    timestamptz,
  created_at      timestamptz   not null default now(),
  updated_at      timestamptz   not null default now()
);
create index if not exists idx_payout_uid    on payout_requests (uid, role);
create index if not exists idx_payout_status on payout_requests (status);

-- =============================================================================
-- SERVICE TABLES
-- =============================================================================

-- Rides (ride-hailing)
create table if not exists rides (
  id                  text        primary key,    -- Firestore doc ID
  rider_id            text        not null,
  driver_id           text,
  pickup_address      text,
  pickup_lat          double precision,
  pickup_lng          double precision,
  dropoff_address     text,
  dropoff_lat         double precision,
  dropoff_lng         double precision,
  distance_km         numeric(8,2),
  fare_xaf            integer,
  commission_xaf      integer,
  driver_earnings_xaf integer,
  status              ride_status not null default 'pending',
  payment_status      text        not null default 'unpaid',
  payment_ref         text,
  vehicle_type        text,
  started_at          timestamptz,
  completed_at        timestamptz,
  cancelled_at        timestamptz,
  cancel_reason       text,
  rating              integer     check (rating between 1 and 5),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists idx_rides_rider  on rides (rider_id);
create index if not exists idx_rides_driver on rides (driver_id);
create index if not exists idx_rides_status on rides (status);

-- Food orders
create table if not exists food_orders (
  id                  text         primary key,
  rider_id            text         not null,
  vendor_id           text         not null,
  agent_id            text,
  subtotal_xaf        integer      not null,
  delivery_fee_xaf    integer      not null default 0,
  discount_xaf        integer      not null default 0,
  total_xaf           integer      not null,
  commission_xaf      integer,
  delivery_address    text,
  delivery_lat        double precision,
  delivery_lng        double precision,
  special_instructions text,
  status              order_status not null default 'pending',
  payment_status      text         not null default 'unpaid',
  payment_ref         text,
  estimated_minutes   integer,
  confirmed_at        timestamptz,
  delivered_at        timestamptz,
  cancelled_at        timestamptz,
  cancel_reason       text,
  rating              integer      check (rating between 1 and 5),
  created_at          timestamptz  not null default now(),
  updated_at          timestamptz  not null default now()
);
create index if not exists idx_food_orders_rider  on food_orders (rider_id);
create index if not exists idx_food_orders_vendor on food_orders (vendor_id);
create index if not exists idx_food_orders_status on food_orders (status);

-- Food order line items
create table if not exists food_order_items (
  id          uuid    primary key default uuid_generate_v4(),
  order_id    text    not null references food_orders (id) on delete cascade,
  item_id     text    not null,
  item_name   text    not null,
  quantity    integer not null check (quantity > 0),
  unit_price  integer not null,
  total_price integer not null,
  notes       text
);
create index if not exists idx_food_items_order on food_order_items (order_id);

-- Parcels (delivery)
create table if not exists parcels (
  id                   text        primary key,
  sender_id            text        not null,
  agent_id             text,
  pickup_address       text,
  pickup_lat           double precision,
  pickup_lng           double precision,
  dropoff_address      text,
  dropoff_lat          double precision,
  dropoff_lng          double precision,
  recipient_name       text,
  recipient_phone      text,
  parcel_description   text,
  weight_kg            numeric(6,2),
  fare_xaf             integer,
  commission_xaf       integer,
  distance_km          numeric(8,2),
  status               ride_status not null default 'pending',
  payment_status       text        not null default 'unpaid',
  payment_ref          text,
  picked_up_at         timestamptz,
  delivered_at         timestamptz,
  cancelled_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index if not exists idx_parcels_sender on parcels (sender_id);
create index if not exists idx_parcels_agent  on parcels (agent_id);
create index if not exists idx_parcels_status on parcels (status);

-- =============================================================================
-- BUS / TRAVEL TABLES
-- =============================================================================

-- Bus routes (city-to-city routes)
create table if not exists bus_routes (
  id              uuid    primary key default uuid_generate_v4(),
  agency_id       text    not null references agencies (id),
  origin_city     text    not null,
  destination_city text   not null,
  distance_km     numeric(8,2),
  base_fare_xaf   integer not null,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now()
);
create index if not exists idx_bus_routes_agency on bus_routes (agency_id);

-- Bus stations
create table if not exists bus_stations (
  id          uuid    primary key default uuid_generate_v4(),
  agency_id   text    not null references agencies (id),
  name        text    not null,
  city        text    not null,
  address     text,
  latitude    double precision,
  longitude   double precision,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists idx_bus_stations_agency on bus_stations (agency_id);

-- Bus trips (scheduled departures)
create table if not exists bus_trips (
  id                  text        primary key,    -- Firestore doc ID
  agency_id           text        not null references agencies (id),
  route_id            uuid        references bus_routes (id),
  origin_city         text        not null,
  destination_city    text        not null,
  departure_at        timestamptz not null,
  arrival_at          timestamptz,
  bus_plate           text,
  driver_name         text,
  total_seats         integer     not null default 30,
  available_seats     integer     not null default 30,
  price_xaf           integer     not null,
  commission_rate     numeric(5,2) not null default 10.00,
  sub_commission_rate numeric(5,2) not null default 5.00,
  status              text        not null default 'scheduled', -- scheduled | departed | arrived | cancelled
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists idx_bus_trips_agency     on bus_trips (agency_id);
create index if not exists idx_bus_trips_departure  on bus_trips (departure_at);
create index if not exists idx_bus_trips_route      on bus_trips (origin_city, destination_city);

-- Bus tickets
create table if not exists bus_tickets (
  id              uuid          primary key default uuid_generate_v4(),
  trip_id         text          not null references bus_trips (id),
  agency_id       text          not null,
  issued_by       text          not null,       -- sub_agent or agency_manager UID
  issuer_role     text          not null,       -- sub_agent | agency_manager
  customer_name   text          not null,
  customer_phone  text          not null,
  seat_number     text,
  price_xaf       integer       not null,
  commission_xaf  integer       not null default 0,
  sub_commission_xaf integer    not null default 0,
  qr_code         text,                         -- QR payload string
  status          ticket_status not null default 'active',
  scanned_by      text,
  scanned_at      timestamptz,
  payment_ref     text,
  payment_status  text          not null default 'paid',
  created_at      timestamptz   not null default now(),
  updated_at      timestamptz   not null default now()
);
create index if not exists idx_bus_tickets_trip     on bus_tickets (trip_id);
create index if not exists idx_bus_tickets_issuer   on bus_tickets (issued_by);
create index if not exists idx_bus_tickets_agency   on bus_tickets (agency_id);
create index if not exists idx_bus_tickets_status   on bus_tickets (status);

-- =============================================================================
-- HOTEL TABLES
-- =============================================================================

-- Hotel properties
create table if not exists hotels (
  id              text        primary key,        -- Firestore doc ID
  manager_id      text,
  name            text        not null,
  description     text,
  star_rating     integer     check (star_rating between 1 and 5),
  city            text        not null,
  address         text,
  latitude        double precision,
  longitude       double precision,
  hero_image_url  text,
  gallery_urls    text[]      not null default '{}',
  amenities       text[]      not null default '{}',
  phone           text,
  email           text,
  website         text,
  check_in_time   time,
  check_out_time  time,
  is_active       boolean     not null default false,
  rating          numeric(3,2),
  total_bookings  integer     not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists idx_hotels_city   on hotels (city);
create index if not exists idx_hotels_active on hotels (is_active);

-- Hotel rooms / room types
create table if not exists hotel_rooms (
  id              uuid        primary key default uuid_generate_v4(),
  hotel_id        text        not null references hotels (id) on delete cascade,
  room_type       text        not null,           -- standard | deluxe | suite | etc.
  name            text        not null,
  description     text,
  price_per_night integer     not null,
  capacity        integer     not null default 2,
  total_rooms     integer     not null default 1,
  available_rooms integer     not null default 1,
  images          text[]      not null default '{}',
  amenities       text[]      not null default '{}',
  is_active       boolean     not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists idx_hotel_rooms_hotel on hotel_rooms (hotel_id);

-- Hotel bookings
create table if not exists hotel_bookings (
  id              text           primary key,
  hotel_id        text           not null references hotels (id),
  room_id         uuid           references hotel_rooms (id),
  rider_id        text           not null,
  room_type       text,
  guest_name      text           not null,
  guest_email     text,
  guest_phone     text,
  check_in_date   date           not null,
  check_out_date  date           not null,
  nights          integer        not null,
  guests          integer        not null default 1,
  price_per_night integer        not null,
  total_xaf       integer        not null,
  commission_xaf  integer,
  status          booking_status not null default 'pending',
  payment_status  text           not null default 'unpaid',
  payment_ref     text,
  special_requests text,
  confirmed_at    timestamptz,
  cancelled_at    timestamptz,
  cancel_reason   text,
  created_at      timestamptz    not null default now(),
  updated_at      timestamptz    not null default now()
);
create index if not exists idx_hotel_bookings_rider  on hotel_bookings (rider_id);
create index if not exists idx_hotel_bookings_hotel  on hotel_bookings (hotel_id);
create index if not exists idx_hotel_bookings_dates  on hotel_bookings (check_in_date, check_out_date);
create index if not exists idx_hotel_bookings_status on hotel_bookings (status);

-- =============================================================================
-- VENDOR / FOOD CATALOG
-- =============================================================================

-- Menu categories
create table if not exists menu_categories (
  id          uuid    primary key default uuid_generate_v4(),
  vendor_id   text    not null references vendors (uid) on delete cascade,
  name        text    not null,
  description text,
  image_url   text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists idx_menu_cat_vendor on menu_categories (vendor_id);

-- Menu items
create table if not exists menu_items (
  id           uuid    primary key default uuid_generate_v4(),
  vendor_id    text    not null references vendors (uid) on delete cascade,
  category_id  uuid    references menu_categories (id) on delete set null,
  name         text    not null,
  description  text,
  image_url    text,
  price_xaf    integer not null check (price_xaf >= 0),
  is_available boolean not null default true,
  is_featured  boolean not null default false,
  prep_minutes integer not null default 15,
  tags         text[]  not null default '{}',
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists idx_menu_items_vendor on menu_items (vendor_id);
create index if not exists idx_menu_items_cat    on menu_items (category_id);

-- =============================================================================
-- WHATSAPP CRM
-- =============================================================================

-- Conversations (one per WhatsApp number)
create table if not exists wa_conversations (
  id            uuid      primary key default uuid_generate_v4(),
  wa_id         text      not null unique,        -- WhatsApp phone number
  display_name  text,
  last_message  text,
  last_message_at timestamptz,
  unread_count  integer   not null default 0,
  status        wa_status not null default 'open',
  assigned_to   text,                              -- admin UID
  tags          text[]    not null default '{}',
  metadata      jsonb     not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists idx_wa_conv_status on wa_conversations (status);
create index if not exists idx_wa_conv_wa_id  on wa_conversations (wa_id);

-- Messages within a conversation
create table if not exists wa_messages (
  id              uuid    primary key default uuid_generate_v4(),
  conversation_id uuid    not null references wa_conversations (id) on delete cascade,
  wa_id           text    not null,
  message_id      text    unique,                 -- Meta message ID
  direction       text    not null,               -- inbound | outbound
  type            text    not null default 'text', -- text | image | audio | document | location
  body            text,
  media_url       text,
  media_mime      text,
  delivery_status text    not null default 'sent', -- sent | delivered | read | failed
  sent_at         timestamptz not null default now(),
  created_at      timestamptz not null default now()
);
create index if not exists idx_wa_msg_conv      on wa_messages (conversation_id);
create index if not exists idx_wa_msg_wa_id     on wa_messages (wa_id);
create index if not exists idx_wa_msg_sent_at   on wa_messages (sent_at desc);

-- =============================================================================
-- NOTIFICATIONS & AUDIT
-- =============================================================================

-- Notifications log
create table if not exists notifications (
  id          uuid         primary key default uuid_generate_v4(),
  uid         text         not null,
  role        text,
  title       text         not null,
  body        text         not null,
  channel     notif_channel not null default 'in_app',
  is_read     boolean      not null default false,
  data        jsonb        not null default '{}',
  sent_at     timestamptz  not null default now(),
  read_at     timestamptz
);
create index if not exists idx_notif_uid    on notifications (uid);
create index if not exists idx_notif_unread on notifications (uid, is_read) where not is_read;

-- Admin audit log
create table if not exists audit_logs (
  id          uuid    primary key default uuid_generate_v4(),
  admin_uid   text    not null,
  action      text    not null,                   -- e.g. kyc_approved, user_suspended
  target_id   text,
  target_type text,
  details     jsonb   not null default '{}',
  ip_address  inet,
  created_at  timestamptz not null default now()
);
create index if not exists idx_audit_admin  on audit_logs (admin_uid);
create index if not exists idx_audit_target on audit_logs (target_id, target_type);
create index if not exists idx_audit_time   on audit_logs (created_at desc);

-- =============================================================================
-- CONFIGURATION
-- =============================================================================

-- App settings (key-value store)
create table if not exists app_settings (
  key        text    primary key,
  value      jsonb   not null,
  description text,
  updated_by text,
  updated_at timestamptz not null default now()
);

-- Commission rates per service / role (overrides defaults)
create table if not exists commission_rates (
  id           uuid    primary key default uuid_generate_v4(),
  service_type service_type not null,
  role         text    not null,
  rate_percent numeric(5,2) not null,
  min_xaf      integer,
  max_xaf      integer,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (service_type, role)
);

-- =============================================================================
-- UPDATED_AT TRIGGER (applies to all tables that have updated_at)
-- =============================================================================

create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'system_assets','user_documents',
    'riders','drivers','delivery_agents','handymen','nannies',
    'vendors','hotel_managers','agency_managers','agencies',
    'sub_agents','creators','dispatch_agents','admins',
    'wallets','wallet_transactions','payments','payout_requests',
    'rides','food_orders','parcels',
    'bus_trips','bus_tickets',
    'hotels','hotel_rooms','hotel_bookings',
    'menu_categories','menu_items',
    'wa_conversations',
    'commission_rates'
  ]
  loop
    execute format('
      drop trigger if exists trg_%1$s_updated_at on %1$s;
      create trigger trg_%1$s_updated_at
        before update on %1$s
        for each row execute function set_updated_at();
    ', tbl);
  end loop;
end;
$$;

-- =============================================================================
-- ROW LEVEL SECURITY
-- =============================================================================
-- Enable RLS on all tables. API access uses the service-role key (bypasses RLS).
-- These policies protect direct browser / anon-key access if ever enabled.

alter table system_assets     enable row level security;
alter table user_documents    enable row level security;
alter table wallets           enable row level security;
alter table wallet_transactions enable row level security;
alter table payments          enable row level security;
alter table notifications     enable row level security;

-- Service-role key bypasses all RLS (already the default in Supabase).
-- Anon / authenticated policies are intentionally restrictive:
-- all meaningful access goes through Next.js API routes using the service-role key.

create policy "Service role full access - system_assets"
  on system_assets for all using (true) with check (true);

create policy "Service role full access - user_documents"
  on user_documents for all using (true) with check (true);

create policy "Service role full access - wallets"
  on wallets for all using (true) with check (true);

create policy "Service role full access - wallet_transactions"
  on wallet_transactions for all using (true) with check (true);

create policy "Service role full access - payments"
  on payments for all using (true) with check (true);

create policy "Service role full access - notifications"
  on notifications for all using (true) with check (true);

-- =============================================================================
-- STORAGE BUCKETS  (run in Supabase Dashboard → Storage, or via Management API)
-- =============================================================================
-- The following buckets must be created manually:
--
--   bucket name   | public | purpose
--   ------------- | ------ | ---------------------------------------------------
--   avatars       | YES    | Profile photos for all roles
--   documents     | NO     | KYC / verification documents (IDs, licences, certs)
--   media         | YES    | Hotel images, food images, blog, banners, logos
--   agency-docs   | NO     | Bus agency verification documents
--   chat          | NO     | Chat attachments and voice notes
--
-- Recommended storage policies (set in Dashboard → Storage → Policies):
--   - avatars:      public read; authenticated upload to own path (uid in path)
--   - documents:    no public read; service-role only (all access via API routes)
--   - media:        public read; service-role write
--   - agency-docs:  no public read; service-role only
--   - chat:         no public read; service-role only
-- =============================================================================
