-- EataLyft Boxo and pricing persistence — MariaDB is authoritative.
-- All money is stored as integer minor units (100 minor = 1 XAF).
-- No historical Boxo Firestore records are imported into fresh staging.

CREATE TABLE IF NOT EXISTS service_pricing_policies (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  version INT UNSIGNED NOT NULL,
  policy_json JSON NOT NULL,
  updated_by VARCHAR(128) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT chk_service_pricing_policy_singleton CHECK (id = 1),
  KEY idx_service_pricing_policy_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS boxo_order_intents (
  id CHAR(45) NOT NULL PRIMARY KEY,
  uid VARCHAR(128) NOT NULL,
  kind VARCHAR(40) NOT NULL,
  amount_minor BIGINT NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  miniapp_order_id VARCHAR(250) NOT NULL,
  status ENUM('pending','consumed','cancelled') NOT NULL DEFAULT 'pending',
  metadata JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  consumed_at DATETIME(3) NULL,
  CONSTRAINT fk_boxo_intents_user FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE RESTRICT,
  CONSTRAINT chk_boxo_intent_amount CHECK (amount_minor >= 0),
  UNIQUE KEY uq_boxo_intent_uid_order (uid, miniapp_order_id),
  KEY idx_boxo_intent_status_created (status, created_at),
  KEY idx_boxo_intent_order (miniapp_order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS boxo_order_payments (
  id CHAR(45) NOT NULL PRIMARY KEY,
  intent_id CHAR(45) NOT NULL,
  app_id VARCHAR(250) NOT NULL,
  client_id VARCHAR(250) NOT NULL,
  hostapp_user_id VARCHAR(128) NOT NULL,
  miniapp_order_id VARCHAR(250) NOT NULL,
  amount_minor BIGINT NOT NULL,
  customer_amount_minor BIGINT NOT NULL,
  boxo_wholesale_amount_minor BIGINT NULL,
  pricing_snapshot JSON NULL,
  original_order JSON NULL,
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  status ENUM('in_process','paid','cancelled','failed','expired','fulfilled','refunded') NOT NULL DEFAULT 'in_process',
  fail_reason VARCHAR(500) NULL,
  custom_attributes JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_boxo_payments_intent FOREIGN KEY (intent_id) REFERENCES boxo_order_intents(id) ON DELETE RESTRICT,
  CONSTRAINT fk_boxo_payments_user FOREIGN KEY (hostapp_user_id) REFERENCES users(uid) ON DELETE RESTRICT,
  CONSTRAINT chk_boxo_payment_amounts CHECK (
    amount_minor >= 0 AND customer_amount_minor >= amount_minor
    AND (boxo_wholesale_amount_minor IS NULL OR boxo_wholesale_amount_minor >= 0)
  ),
  UNIQUE KEY uq_boxo_payment_order (client_id, app_id, miniapp_order_id),
  KEY idx_boxo_payment_user_created (hostapp_user_id, created_at),
  KEY idx_boxo_payment_status_created (status, created_at),
  KEY idx_boxo_payment_intent (intent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS boxo_consents (
  uid VARCHAR(128) NOT NULL,
  app_id VARCHAR(250) NOT NULL,
  client_id VARCHAR(250) NOT NULL,
  consent_version VARCHAR(80) NOT NULL DEFAULT 'v1',
  consented_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  revoked_at DATETIME(3) NULL,
  source VARCHAR(40) NOT NULL DEFAULT 'boxo_sdk',
  PRIMARY KEY (uid, app_id),
  CONSTRAINT fk_boxo_consents_user FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE,
  KEY idx_boxo_consents_client_app (client_id, app_id),
  KEY idx_boxo_consents_revoked (revoked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Fee administration permissions. Super-admin receives all newly added
-- permissions; ordinary admins may view pricing but cannot change fee policy
-- unless a super-admin explicitly assigns fees.manage to a custom role.
INSERT IGNORE INTO permissions (slug,description) VALUES
 ('fees.read','View service fees and pricing configuration'),
 ('fees.manage','Create and update service fee and pricing configuration'),
 ('pricing.read','View customer pricing quotes and policy versions'),
 ('pricing.manage','Manage customer pricing policies');

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p
  ON p.slug IN ('fees.read','pricing.read')
WHERE r.slug='admin';

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.slug='super_admin'
  AND p.slug IN ('fees.read','fees.manage','pricing.read','pricing.manage');

-- Maviance callback inbox only. This table does not mark payments paid or
-- trigger fulfilment; the verified quote/collect/ledger lifecycle is a
-- separate feature and remains disabled until provider acceptance testing.
CREATE TABLE IF NOT EXISTS maviance_webhook_events (
  id CHAR(64) NOT NULL PRIMARY KEY,
  delivery_id VARCHAR(80) NOT NULL,
  ptn VARCHAR(180) NOT NULL,
  trid VARCHAR(180) NOT NULL,
  provider_timestamp VARCHAR(80) NULL,
  error_code VARCHAR(100) NULL,
  provider_status VARCHAR(20) NOT NULL,
  normalized_status ENUM('pending','success','failed','reversed') NOT NULL,
  processing_status ENUM('unmatched','matched','processed') NOT NULL DEFAULT 'unmatched',
  payload_json JSON NOT NULL,
  raw_body LONGTEXT NOT NULL,
  received_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_maviance_delivery_id (delivery_id),
  KEY idx_maviance_trid_status (trid,normalized_status),
  KEY idx_maviance_received (received_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
