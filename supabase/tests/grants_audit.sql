-- D1 — Grants audit (READ-ONLY). Run manually on STAGING (and, after
-- approval, production) in the Supabase SQL editor or psql:
--   psql "$STAGING_DB_URL" -f supabase/tests/grants_audit.sql
-- Never prints keys. Attach the output to the deploy review.

-- 1. Per-table privileges for the three roles (empty = no grant).
SELECT t.schemaname AS schema,
       t.tablename AS tbl,
       COALESCE((SELECT string_agg(privilege_type, ',' ORDER BY privilege_type)
                 FROM information_schema.role_table_grants g
                 WHERE g.table_schema = t.schemaname AND g.table_name = t.tablename
                   AND g.grantee = 'service_role'), '(none)') AS service_role,
       COALESCE((SELECT string_agg(privilege_type, ',' ORDER BY privilege_type)
                 FROM information_schema.role_table_grants g
                 WHERE g.table_schema = t.schemaname AND g.table_name = t.tablename
                   AND g.grantee = 'authenticated'), '(none)') AS authenticated,
       COALESCE((SELECT string_agg(privilege_type, ',' ORDER BY privilege_type)
                 FROM information_schema.role_table_grants g
                 WHERE g.table_schema = t.schemaname AND g.table_name = t.tablename
                   AND g.grantee = 'anon'), '(none)') AS anon
FROM pg_tables t
WHERE t.schemaname = 'public'
ORDER BY t.tablename;

-- 2. Default privileges (what FUTURE tables/sequences/functions get).
SELECT defaclrole::regrole AS for_role,
       defaclnamespace::regnamespace AS schema,
       defaclobjtype AS objtype,
       defaclacl AS acl
FROM pg_default_acl
WHERE defaclnamespace = 'public'::regnamespace OR defaclnamespace = 0;

-- 3. RLS status per table (enabled? policies count?).
SELECT c.relname AS tbl,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS force_rls,
       (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;

-- 4. The exact historical symptom set: which of these deny service_role?
SELECT t.tablename AS tbl,
       NOT EXISTS (SELECT 1 FROM information_schema.role_table_grants g
                   WHERE g.table_schema = 'public' AND g.table_name = t.tablename
                     AND g.grantee = 'service_role'
                     AND g.privilege_type IN ('SELECT', 'ALL')) AS service_role_would_be_denied
FROM (VALUES ('profiles'), ('rides'), ('food_orders'), ('parcels'), ('listings'),
             ('kyc_profiles'), ('app_settings'), ('role_permissions'), ('wallets')) AS t(tablename);
