-- Persist the exact role selected at login so refresh never silently downgrades sessions to rider.
-- IF NOT EXISTS makes this safe to retry if DDL succeeded but migration bookkeeping did not.
ALTER TABLE user_sessions
  ADD COLUMN IF NOT EXISTS role_slug VARCHAR(80) NOT NULL DEFAULT 'rider' AFTER uid;

CREATE INDEX IF NOT EXISTS idx_user_sessions_role ON user_sessions (role_slug);
