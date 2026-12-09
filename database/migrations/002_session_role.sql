-- Persist the exact role selected at login so refresh never silently downgrades sessions to rider.
ALTER TABLE user_sessions
  ADD COLUMN role_slug VARCHAR(80) NOT NULL DEFAULT 'rider' AFTER uid,
  ADD KEY idx_user_sessions_role (role_slug);
