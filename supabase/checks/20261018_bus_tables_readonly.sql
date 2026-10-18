-- EATALYFT — READ-ONLY inspection of the bus domain (ITEM 0.3).
--
-- Safe to run in the Supabase SQL editor: this script only READS catalogs.
-- It contains NO data rows, NO DDL, NO writes. Run it before applying any
-- manifest migration so the design can be checked against what actually
-- exists in the target database.
--
-- Output: one row per bus_% table with columns, RLS status and grants.

-- ── 0. Do the bus tables exist at all? ────────────────────────────────────────
SELECT c.relname AS table_name,
       c.relkind AS relkind,
       c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname LIKE 'bus\_%' ESCAPE '\'
ORDER BY c.relname;

-- ── 1. Columns of every bus_% table (names, types, nullability, default) ──────
SELECT t.table_name,
       t.ordinal_position,
       t.column_name,
       t.data_type,
       t.is_nullable,
       t.column_default
FROM information_schema.columns t
WHERE t.table_schema = 'public'
  AND t.table_name LIKE 'bus\_%' ESCAPE '\'
ORDER BY t.table_name, t.ordinal_position;

-- ── 2. RLS enabled? and how many policies per table ───────────────────────────
SELECT c.relname AS table_name,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS rls_forced,
       (SELECT count(*) FROM pg_policies p
         WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname LIKE 'bus\_%' ESCAPE '\'
ORDER BY c.relname;

-- ── 3. The policies themselves (name, command, roles, using/with-check) ───────
SELECT p.tablename,
       p.policyname,
       p.cmd,
       p.roles,
       p.qual       AS using_expression,
       p.with_check AS with_check_expression
FROM pg_policies p
WHERE p.schemaname = 'public'
  AND p.tablename LIKE 'bus\_%' ESCAPE '\'
ORDER BY p.tablename, p.policyname;

-- ── 4. Table grants for the three roles that matter ───────────────────────────
SELECT table_name, grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name LIKE 'bus\_%' ESCAPE '\'
  AND grantee IN ('anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, privilege_type;

-- ── 5. Is a manifest migration already applied in this database? ──────────────
SELECT c.relname AS table_name
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('bus_manifests', 'bus_manifest_items', 'bus_manifest_downloads')
ORDER BY c.relname;

-- ── 6. Storage buckets the manifest feature depends on ────────────────────────
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('trip-manifests', 'agency-logos', 'agency-docs')
ORDER BY id;

-- ── 7. Helper functions referenced by manifest RLS ────────────────────────────
SELECT n.nspname AS schema, p.proname, p.prosecdef AS security_definer,
       pg_get_function_identity_arguments(p.oid) AS args
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE p.proname IN ('manifest_can_read', 'is_admin')
ORDER BY p.proname;
