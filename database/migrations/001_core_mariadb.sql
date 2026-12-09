-- EataLyft MariaDB foundation — fresh staging schema only.
-- Engine: InnoDB. Monetary values are integer XAF minor units.
-- This migration intentionally contains no PostgreSQL, Supabase, RLS, or Firestore SQL.
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(190) NOT NULL PRIMARY KEY,
  checksum CHAR(64) NOT NULL,
  applied_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  uid VARCHAR(128) NOT NULL PRIMARY KEY,
  email VARCHAR(254) NULL,
  email_normalized VARCHAR(254) NULL,
  phone VARCHAR(32) NULL,
  full_name VARCHAR(160) NOT NULL,
  status ENUM('active','pending','suspended','deleted') NOT NULL DEFAULT 'pending',
  email_verified_at DATETIME(3) NULL,
  phone_verified_at DATETIME(3) NULL,
  last_login_at DATETIME(3) NULL,
  profile_json JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_users_email_normalized (email_normalized),
  UNIQUE KEY uq_users_phone (phone),
  KEY idx_users_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(80) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NULL,
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_roles_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(120) NOT NULL,
  description VARCHAR(255) NULL,
  UNIQUE KEY uq_permissions_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_roles (
  uid VARCHAR(128) NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('active','revoked') NOT NULL DEFAULT 'active',
  assigned_by VARCHAR(128) NULL,
  assigned_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (uid, role_id),
  CONSTRAINT fk_user_roles_user FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE,
  CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT,
  KEY idx_user_roles_role_status (role_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_sessions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  uid VARCHAR(128) NOT NULL,
  refresh_token_hash CHAR(64) NULL,
  user_agent VARCHAR(512) NULL,
  ip_address VARCHAR(45) NULL,
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_user_sessions_user FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE,
  KEY idx_user_sessions_uid_expiry (uid, expires_at),
  KEY idx_user_sessions_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wallets (
  uid VARCHAR(128) NOT NULL PRIMARY KEY,
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  available_balance_minor BIGINT NOT NULL DEFAULT 0,
  total_earned_minor BIGINT NOT NULL DEFAULT 0,
  status ENUM('active','frozen','closed') NOT NULL DEFAULT 'active',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_wallets_user FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE RESTRICT,
  CONSTRAINT chk_wallet_nonnegative CHECK (available_balance_minor >= 0),
  KEY idx_wallets_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ledger_accounts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_uid VARCHAR(128) NOT NULL DEFAULT '',
  kind ENUM('user_wallet','agency_wallet','platform_revenue','platform_fees','escrow','provider_clearing','withdrawals_pending') NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  balance_minor BIGINT NOT NULL DEFAULT 0,
  status ENUM('active','frozen','closed') NOT NULL DEFAULT 'active',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ledger_account_owner_kind_currency (owner_uid, kind, currency),
  KEY idx_ledger_account_kind (kind, currency)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Platform accounts use the reserved owner_uid '__PLATFORM__'; no user foreign key is applied.
INSERT IGNORE INTO ledger_accounts (owner_uid,kind,currency) VALUES
 ('__PLATFORM__','platform_revenue','XAF'),('__PLATFORM__','platform_fees','XAF'),
 ('__PLATFORM__','escrow','XAF'),('__PLATFORM__','provider_clearing','XAF'),
 ('__PLATFORM__','withdrawals_pending','XAF');

CREATE TABLE IF NOT EXISTS ledger_transactions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  idempotency_key VARCHAR(190) NOT NULL,
  reference VARCHAR(190) NULL,
  transaction_type VARCHAR(60) NOT NULL,
  service_vertical VARCHAR(40) NULL,
  status ENUM('posted','reversed','pending') NOT NULL DEFAULT 'posted',
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  gross_amount_minor BIGINT NOT NULL DEFAULT 0,
  fee_amount_minor BIGINT NOT NULL DEFAULT 0,
  net_amount_minor BIGINT NOT NULL DEFAULT 0,
  metadata JSON NULL,
  created_by VARCHAR(128) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ledger_idempotency (idempotency_key),
  KEY idx_ledger_reference (reference),
  KEY idx_ledger_service_created (service_vertical, created_at),
  KEY idx_ledger_created (created_at),
  CONSTRAINT fk_ledger_tx_creator FOREIGN KEY (created_by) REFERENCES users(uid) ON DELETE SET NULL,
  CONSTRAINT chk_ledger_amounts CHECK (gross_amount_minor >= 0 AND fee_amount_minor >= 0 AND net_amount_minor >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ledger_entries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transaction_id CHAR(36) NOT NULL,
  account_id BIGINT UNSIGNED NOT NULL,
  direction ENUM('debit','credit') NOT NULL,
  amount_minor BIGINT NOT NULL,
  balance_after_minor BIGINT NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  entry_type VARCHAR(60) NOT NULL,
  reference VARCHAR(190) NULL,
  metadata JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ledger_entries_tx FOREIGN KEY (transaction_id) REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ledger_entries_account FOREIGN KEY (account_id) REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
  CONSTRAINT chk_ledger_entry_amount CHECK (amount_minor > 0),
  KEY idx_ledger_entries_tx (transaction_id),
  KEY idx_ledger_entries_account_created (account_id, created_at),
  KEY idx_ledger_entries_reference (reference),
  KEY idx_ledger_entries_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TRIGGER IF EXISTS trg_ledger_entries_no_update;
DROP TRIGGER IF EXISTS trg_ledger_entries_no_delete;
DELIMITER $$
CREATE TRIGGER trg_ledger_entries_no_update BEFORE UPDATE ON ledger_entries
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'LEDGER_IMMUTABLE: ledger_entries are append-only';
END$$
CREATE TRIGGER trg_ledger_entries_no_delete BEFORE DELETE ON ledger_entries
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'LEDGER_IMMUTABLE: ledger_entries are append-only';
END$$
DELIMITER ;

CREATE TABLE IF NOT EXISTS payment_intents (
  id CHAR(36) NOT NULL PRIMARY KEY,
  uid VARCHAR(128) NOT NULL,
  reference VARCHAR(190) NOT NULL,
  provider VARCHAR(60) NOT NULL,
  provider_transaction_id VARCHAR(190) NULL,
  provider_service VARCHAR(80) NULL,
  status ENUM('created','pending','succeeded','failed','cancelled','refunded') NOT NULL DEFAULT 'created',
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  amount_minor BIGINT NOT NULL,
  fee_minor BIGINT NOT NULL DEFAULT 0,
  gross_amount_minor BIGINT NOT NULL,
  external_reference VARCHAR(190) NULL,
  metadata JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_payment_intent_reference (reference),
  UNIQUE KEY uq_payment_provider_tx (provider, provider_transaction_id),
  CONSTRAINT fk_payment_intents_user FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE RESTRICT,
  KEY idx_payment_intents_uid_created (uid, created_at),
  KEY idx_payment_intents_status_created (status, created_at),
  CONSTRAINT chk_payment_intent_amounts CHECK (amount_minor >= 0 AND fee_minor >= 0 AND gross_amount_minor >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS service_payment_links (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  uid VARCHAR(128) NOT NULL,
  mission_type VARCHAR(40) NOT NULL,
  mission_id VARCHAR(190) NOT NULL,
  service_vertical VARCHAR(40) NOT NULL,
  status ENUM('paid','refunded') NOT NULL DEFAULT 'paid',
  amount_minor BIGINT NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  ledger_transaction_id CHAR(36) NOT NULL,
  refund_ledger_transaction_id CHAR(36) NULL,
  refunded_at DATETIME(3) NULL,
  idempotency_key VARCHAR(190) NOT NULL,
  metadata JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_service_payment_mission (mission_type,mission_id),
  UNIQUE KEY uq_service_payment_ledger (ledger_transaction_id),
  UNIQUE KEY uq_service_payment_idempotency (idempotency_key),
  CONSTRAINT fk_service_payment_user FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE RESTRICT,
  CONSTRAINT fk_service_payment_ledger FOREIGN KEY (ledger_transaction_id) REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_service_payment_refund_ledger FOREIGN KEY (refund_ledger_transaction_id) REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
  KEY idx_service_payment_uid_created (uid,created_at),
  KEY idx_service_payment_vertical_status (service_vertical,status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS outbox_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_key VARCHAR(190) NOT NULL,
  event_type VARCHAR(120) NOT NULL,
  aggregate_id VARCHAR(190) NOT NULL,
  payload JSON NOT NULL,
  status ENUM('pending','processing','processed','failed','dead') NOT NULL DEFAULT 'pending',
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  last_error TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  processed_at DATETIME(3) NULL,
  UNIQUE KEY uq_outbox_event_key (event_key),
  KEY idx_outbox_status_created (status,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS boxo_webhook_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id VARCHAR(190) NOT NULL,
  event_type VARCHAR(120) NOT NULL,
  payload JSON NOT NULL,
  status ENUM('received','processing','processed','failed','dead') NOT NULL DEFAULT 'received',
  error_message TEXT NULL,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  received_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  processed_at DATETIME(3) NULL,
  UNIQUE KEY uq_boxo_event_id (event_id),
  KEY idx_boxo_status_updated (status, updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bus_ticket_settlements (
  id CHAR(36) NOT NULL PRIMARY KEY,
  ticket_id VARCHAR(190) NOT NULL,
  booking_id VARCHAR(190) NOT NULL,
  passenger_uid VARCHAR(128) NOT NULL,
  agency_uid VARCHAR(128) NOT NULL,
  trip_id VARCHAR(190) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  ticket_fare_minor BIGINT NOT NULL,
  platform_fee_minor BIGINT NOT NULL DEFAULT 20000,
  total_paid_minor BIGINT NOT NULL,
  ledger_transaction_id CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_bus_ticket_settlement_ticket (ticket_id),
  KEY idx_bus_ticket_settlement_ledger (ledger_transaction_id),
  KEY idx_bus_ticket_settlement_booking (booking_id),
  CONSTRAINT fk_bus_settlement_passenger FOREIGN KEY (passenger_uid) REFERENCES users(uid) ON DELETE RESTRICT,
  CONSTRAINT fk_bus_settlement_agency FOREIGN KEY (agency_uid) REFERENCES users(uid) ON DELETE RESTRICT,
  CONSTRAINT fk_bus_settlement_ledger FOREIGN KEY (ledger_transaction_id) REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
  CONSTRAINT chk_bus_settlement_amounts CHECK (ticket_fare_minor > 0 AND platform_fee_minor >= 0 AND total_paid_minor = ticket_fare_minor + platform_fee_minor),
  KEY idx_bus_settlement_agency_created (agency_uid, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor_uid VARCHAR(128) NULL,
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(190) NULL,
  metadata JSON NULL,
  ip_address VARCHAR(45) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_uid) REFERENCES users(uid) ON DELETE SET NULL,
  KEY idx_audit_actor_created (actor_uid, created_at),
  KEY idx_audit_entity (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO roles (slug,name,is_system) VALUES
 ('rider','Rider',1),('customer','Customer',1),('driver','Driver',1),('delivery_agent','Delivery Agent',1),('creator','Creator',1),
 ('vendor','Vendor',1),('agency','Agency',1),('sub_agent','Sub Agent',1),('agency_manager','Agency Manager',1),
 ('station_agent','Station Agent',1),('accountant','Accountant',1),('merchant','Merchant',1),('partner','Partner',1),
 ('realtor','Realtor',1),('hotel_manager','Hotel Manager',1),('dispatcher','Dispatcher',1),('handyman','Handyman',1),('nanny','Nanny',1),
 ('admin','Administrator',1),('super_admin','Super Administrator',1);
