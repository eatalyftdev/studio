-- RLS + consistency suite for 20261011_bus_manifests.sql (ITEM 4).
-- NOT a migration: never auto-applied. Run MANUALLY on STAGING only, after
-- applying 20261011_bus_manifests.sql:
--
--   psql "$STAGING_DB_URL" -f supabase/tests/bus_manifests_rls.sql
--
-- Full actor matrix: anon, customer (no membership), sub-agent of agency A,
-- manager of agency A, manager of agency B, platform admin.
-- Negative: agency B / customer / anon read nothing of A; downloads are
-- server-only; authenticated writes are denied.
-- Any RAISE EXCEPTION = FAIL.
--
-- NOTE: the SECURITY DEFINER helper compares `mem.profile_id::text` with the
-- caller's uid text, so the caller uids below are uuid-form (as the policy
-- requires for a match against the uuid-keyed membership mirror).

-- ── 0. Read-only consistency pre-flight (safe on any DB) ──────────────────
SELECT trip_id, version, COUNT(*) AS n
FROM public.bus_manifests
GROUP BY trip_id, version
HAVING COUNT(*) > 1;

SELECT i.id FROM public.bus_manifest_items i
LEFT JOIN public.bus_manifests m ON m.id = i.manifest_id
WHERE m.id IS NULL LIMIT 20;

-- ── 1. Scratch seed (service role / owner) ────────────────────────────────
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Agency A manifest + one item (owned by manager of A).
INSERT INTO public.bus_manifests
  (id, agency_id, trip_id, version, status, generated_by, data_hash, trip_snapshot, totals)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'agency-A', 'trip-A1', 1, 'final',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'h', '{}', '{}')
ON CONFLICT (trip_id, version) DO NOTHING;

INSERT INTO public.bus_manifest_items
  (manifest_id, ticket_id, seat_label, traveller_name, phone, sold_by_user_id, sold_by_name, source, payment_method, amount_xaf)
VALUES
  ('11111111-1111-1111-1111-111111111111', 't1', '12A', 'Test Rider', '+237600000000',
   'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Sub A', 'counter', 'cash', 5000)
ON CONFLICT (manifest_id, ticket_id) DO NOTHING;

-- Membership mirror: org A (manager-a + sub-a), org B (manager-b).
INSERT INTO public.organizations (id, source_table, source_id) VALUES
  ('22222222-2222-2222-2222-222222222222', 'agencies', 'agency-A'),
  ('33333333-3333-3333-3333-333333333333', 'agencies', 'agency-B')
ON CONFLICT DO NOTHING;

INSERT INTO public.profiles (id, role) VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'customer'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'manager'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'sub_agent'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'manager'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'admin')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.memberships (organization_id, profile_id) VALUES
  ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), -- manager A
  ('22222222-2222-2222-2222-222222222222', 'cccccccc-cccc-cccc-cccc-cccccccccccc'), -- sub-agent A
  ('33333333-3333-3333-3333-333333333333', 'dddddddd-dddd-dddd-dddd-dddddddddddd')  -- manager B
ON CONFLICT DO NOTHING;

-- ── 2. Test helper ────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.__rls_assert(p_name TEXT, p_ok BOOLEAN)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF NOT p_ok THEN RAISE EXCEPTION 'RLS FAIL: %', p_name; END IF;
  RAISE NOTICE 'RLS ok: %', p_name;
END $$;

-- ── 3. anon reads nothing ─────────────────────────────────────────────────
RESET ROLE;
SET ROLE anon;
SELECT public.__rls_assert('anon sees no manifests',
  (SELECT count(*) FROM public.bus_manifests) = 0);
SELECT public.__rls_assert('anon sees no items',
  (SELECT count(*) FROM public.bus_manifest_items) = 0);
RESET ROLE;

-- ── 4. customer (authenticated, no membership) reads nothing ──────────────
SET ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
SELECT public.__rls_assert('customer sees no manifests',
  (SELECT count(*) FROM public.bus_manifests) = 0);
SELECT public.__rls_assert('customer sees no items',
  (SELECT count(*) FROM public.bus_manifest_items) = 0);
RESET ROLE;

-- ── 5. sub-agent of agency A reads agency A only ──────────────────────────
SET ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
SELECT public.__rls_assert('sub-agent A sees the manifest',
  (SELECT count(*) FROM public.bus_manifests WHERE id = '11111111-1111-1111-1111-111111111111') = 1);
SELECT public.__rls_assert('sub-agent A sees the item',
  (SELECT count(*) FROM public.bus_manifest_items WHERE manifest_id = '11111111-1111-1111-1111-111111111111') = 1);
RESET ROLE;

-- ── 6. manager of agency A reads agency A ─────────────────────────────────
SET ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
SELECT public.__rls_assert('manager A sees the manifest',
  (SELECT count(*) FROM public.bus_manifests WHERE id = '11111111-1111-1111-1111-111111111111') = 1);
RESET ROLE;

-- ── 7. manager of agency B reads NOTHING of agency A ──────────────────────
SET ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
SELECT public.__rls_assert('manager B sees no manifests of A',
  (SELECT count(*) FROM public.bus_manifests WHERE id = '11111111-1111-1111-1111-111111111111') = 0);
SELECT public.__rls_assert('manager B sees no items of A',
  (SELECT count(*) FROM public.bus_manifest_items WHERE manifest_id = '11111111-1111-1111-1111-111111111111') = 0);
RESET ROLE;

-- ── 8. admin reads all ────────────────────────────────────────────────────
SET ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
SELECT public.__rls_assert('admin sees the manifest',
  (SELECT count(*) FROM public.bus_manifests WHERE id = '11111111-1111-1111-1111-111111111111') = 1);
SELECT public.__rls_assert('admin sees the item',
  (SELECT count(*) FROM public.bus_manifest_items WHERE manifest_id = '11111111-1111-1111-1111-111111111111') = 1);
SELECT public.__rls_assert('downloads are server-only (admin sees none)',
  (SELECT count(*) FROM public.bus_manifest_downloads) = 0);
RESET ROLE;

-- ── 9. Writes denied for authenticated ────────────────────────────────────
SET ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
DO $$
BEGIN
  BEGIN
    INSERT INTO public.bus_manifests (agency_id, trip_id, version, generated_by, data_hash) VALUES ('x','y',9,'z','h');
    RAISE EXCEPTION 'RLS FAIL: authenticated insert allowed';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'RLS ok: authenticated insert denied';
  END;
END $$;
RESET ROLE;

-- ── 10. Cleanup scratch rows + helper ─────────────────────────────────────
DELETE FROM public.bus_manifest_items WHERE manifest_id = '11111111-1111-1111-1111-111111111111';
DELETE FROM public.bus_manifests WHERE id = '11111111-1111-1111-1111-111111111111';
DELETE FROM public.memberships WHERE organization_id IN
  ('22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333');
DELETE FROM public.organizations WHERE id IN
  ('22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333');
DROP FUNCTION IF EXISTS public.__rls_assert(TEXT, BOOLEAN);
