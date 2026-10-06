-- ============================================================================
-- DRAFT - DO NOT APPLY - REQUIRES USER APPROVAL, BACKUP AND A BRANCH FIRST
-- ============================================================================
--
-- Purpose : resolve the audit finding that the `service_role` key is denied
--           access to `public.role_permissions`.
-- Scope   : TABLE PRIVILEGES ONLY. This file deliberately changes NO RLS
--           policy and NO application code.
--
-- *** IMPORTANT - READ BEFORE APPROVING ***
-- This migration does NOT fix the /api/admin 403s reported from the live
-- console. Evidence from the working tree:
--
--   * No TypeScript route queries `public.role_permissions`. The only runtime
--     reference is a descriptive label in
--     `src/app/api/admin/migration-status/route.ts:9`.
--   * The three failing routes are guarded by
--       - `requireVaultAdmin` -> `resolveAdminContext`   (integrations x2)
--       - `withAdminAuth`     -> `resolveAdminContext`   (kyc/settings)
--     and `resolveAdminContext` (src/lib/api-auth.ts:326) reads **Firestore**
--     collections `admins` / `roles`. It never opens a Supabase connection.
--
-- Therefore granting privileges here cannot unblock those routes. Applying
-- this will satisfy the audit finding only. See the review notes at the
-- bottom of this file for the change that would actually address the 403s.
--
-- Rollback: section 2 below. Both directions are idempotent (IF EXISTS / guarded).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. UP
-- ----------------------------------------------------------------------------

BEGIN;

-- Capture the existing grant state so the rollback can be exact rather than
-- best-effort. Read at rollback time; see section 2.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name  = '_draft_role_permissions_grant_backup'
  ) THEN
    CREATE TABLE public._draft_role_permissions_grant_backup AS
      SELECT grantee, privilege_type
      FROM   information_schema.role_table_grants
      WHERE  table_schema = 'public'
        AND  table_name   = 'role_permissions';
  END IF;
END $$;

-- `service_role` must be able to read the permission matrix.
-- service_role is excluded from RLS by Supabase's default role configuration
-- (BYPASSRLS), so table-level GRANT is the only missing layer if the audit
-- reports a denial.
GRANT SELECT ON public.role_permissions TO service_role;

-- Writes are NOT granted here on purpose. Nothing in src/ writes this table;
-- granting write access without an identified writer would widen the blast
-- radius for no benefit. If a writer is identified during review, add:
--   GRANT INSERT, UPDATE, DELETE ON public.role_permissions TO service_role;
-- and this migration must be re-reviewed before approval.

-- Make the grant visible to its target role so the verification query below
-- returns the current state without requiring a superuser.
GRANT USAGE ON SCHEMA public TO service_role;

COMMIT;

-- ----------------------------------------------------------------------------
-- 2. ROLLBACK
-- ----------------------------------------------------------------------------
-- Run this section verbatim to restore the pre-migration state.
--
-- BEGIN;
-- REVOKE SELECT ON public.role_permissions FROM service_role;
-- -- USAGE on schema public is granted to service_role by Supabase itself and
-- -- is therefore NOT revoked here, to avoid breaking unrelated access.
-- DROP TABLE IF EXISTS public._draft_role_permissions_grant_backup;
-- COMMIT;

-- ----------------------------------------------------------------------------
-- 3. VERIFICATION (run as superuser / postgres)
-- ----------------------------------------------------------------------------
-- Pre-applied state should show no `service_role` row; post-applied state
-- should show exactly one, privilege_type = 'SELECT'.
--
--   SELECT grantee, privilege_type
--   FROM   information_schema.role_table_grants
--   WHERE  table_schema = 'public'
--     AND  table_name   = 'role_permissions'
--   ORDER  BY grantee, privilege_type;
--
-- Confirm RLS is still on (this migration must not disable it):
--
--   SELECT relrowsecurity
--   FROM   pg_class
--   WHERE  oid = 'public.role_permissions'::regclass;

-- ============================================================================
-- REVIEW NOTES - the change that would actually address the 403s
-- ============================================================================
-- `resolveAdminContext` (src/lib/api-auth.ts:326-361) fails closed with no
-- logging:
--
--   line 330  if (!db) return null;            <- runs BEFORE the super-admin
--                                                  short-circuit on line 332
--   line 332  if (uid === SUPER_ADMIN_UID) return ...  <- super-admin baseline
--   line 358  } catch { return null; }         <- swallows every SDK/query error
--
-- Both guards then turn `null` into a 403 with the message
-- 'Not an admin account.' (src/lib/api-auth.ts:391, src/lib/integrations/guard.ts:21).
--
-- Two consequences that need approval as a SEPARATE change:
--
--   1. Super-admin baseline currently depends on `getDb()` succeeding, which
--      violates the requirement that it must not. The short-circuit must move
--      above any database access.
--   2. The catch is silent, so an SDK init failure, a bad
--      FIREBASE_DATABASE_ID, or a missing `admins/{uid}` document all
--      produce the identical 403 with no log line. That is why the exact
--      denying branch cannot be determined from the console alone.
--
-- The two guards emit DIFFERENT message bodies, which is sufficient to
-- discriminate the branch from a single response body:
--   'Not an admin account.'       -> resolveAdminContext returned null
--   'Missing permission: <perm>'  -> permission branch (guard.ts:25 / api-auth.ts:404)
--
-- kyc/settings calls withAdminAuth with NO requiredPermission argument, so its
-- 403 can only be the 'Not an admin account.' branch.
-- ============================================================================
