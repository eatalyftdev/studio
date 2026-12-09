-- Authentication/RBAC and OTP persistence on the authoritative MariaDB database.
-- Safe for fresh staging; idempotent so it can be rerun after partial DDL success.

CREATE TABLE IF NOT EXISTS otp_requests (
  id CHAR(36) NOT NULL PRIMARY KEY,
  phone_hash CHAR(64) NOT NULL,
  phone_masked VARCHAR(40) NOT NULL,
  country_code CHAR(2) NULL,
  channel VARCHAR(20) NOT NULL,
  code_hash CHAR(64) NOT NULL,
  purpose VARCHAR(20) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  max_attempts INT UNSIGNED NOT NULL DEFAULT 5,
  status ENUM('pending','verified','expired','failed') NOT NULL DEFAULT 'pending',
  provider_message_id VARCHAR(190) NULL,
  delivery_status VARCHAR(40) NULL,
  delivery_error VARCHAR(500) NULL,
  ip VARCHAR(45) NULL,
  device_id VARCHAR(128) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_otp_phone_status_created (phone_hash,status,created_at),
  KEY idx_otp_device_created (device_id,created_at),
  KEY idx_otp_created (created_at),
  KEY idx_otp_provider_message (provider_message_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS otp_blocks (
  subject_type VARCHAR(24) NOT NULL,
  subject_value VARCHAR(128) NOT NULL,
  reason VARCHAR(120) NOT NULL,
  blocked_until DATETIME(3) NOT NULL,
  strike_count INT UNSIGNED NOT NULL DEFAULT 1,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (subject_type,subject_value),
  KEY idx_otp_blocks_until (blocked_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS signup_sessions (
  phone VARCHAR(24) NOT NULL PRIMARY KEY,
  token_hash CHAR(64) NOT NULL,
  state VARCHAR(32) NOT NULL,
  profile_json JSON NULL,
  expires_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_signup_sessions_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reserved_phones (
  phone VARCHAR(24) NOT NULL PRIMARY KEY,
  reason ENUM('registered','deleted','blocked') NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS app_settings (
  `key` VARCHAR(190) NOT NULL PRIMARY KEY,
  `value` LONGTEXT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO permissions (slug,description) VALUES
 ('users.read','View user directory and account details'),
 ('users.create','Create user accounts'),
 ('users.manage','Activate, suspend and manage user accounts'),
 ('roles.read','View roles and permission assignments'),
 ('roles.manage','Create and edit non-system roles and their permissions'),
 ('roles.assign','Assign and revoke roles on user accounts'),
 ('admins.manage','Manage administrator accounts and administrator privileges'),
 ('audit.read','View administrative audit logs'),
 ('finance.read','View financial information'),
 ('finance.manage','Manage financial operations'),
 ('missions.read','View missions and operations'),
 ('missions.manage','Manage missions and operations'),
 ('settings.manage','Manage platform settings');

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.slug='super_admin';

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p
  ON p.slug IN ('users.read','users.create','users.manage','roles.read','roles.assign',
                'finance.read','missions.read','missions.manage')
WHERE r.slug='admin';

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.slug IN ('users.read','roles.read')
WHERE r.slug IN ('accountant','dispatcher','agency_manager','station_agent');

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.slug='finance.read'
WHERE r.slug='accountant';

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.slug IN ('missions.read','missions.manage')
WHERE r.slug IN ('dispatcher','agency_manager','station_agent');
