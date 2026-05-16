-- ============================================================
-- EataLyft — RLS Helper Functions (010) — SUPABASE version
-- Uses auth.uid() (built-in Supabase function).
-- Run via: psql $SUPABASE_DB_URL < scripts/010_rls_helpers.sql
-- ============================================================

-- Enable RLS on every public table
DO $$ DECLARE t TEXT;
BEGIN
  FOR t IN
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- ── Role-check helpers (mirror Firestore helpers exactly) ─────

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS user_role LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.get_my_status()
RETURNS account_status LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT status FROM public.profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.is_authenticated()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT auth.uid() IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'superadmin' AND status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin','superadmin') AND status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION public.is_accountant()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'accountant' AND status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION public.is_dispatch()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('dispatch','admin','superadmin') AND status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION public.is_driver()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'driver'
  )
$$;

CREATE OR REPLACE FUNCTION public.is_agent()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'agent'
  )
$$;

CREATE OR REPLACE FUNCTION public.is_influencer()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('influencer','creator')
  )
$$;

CREATE OR REPLACE FUNCTION public.is_finance_role()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('admin','superadmin','accountant')
      AND status = 'active'
  )
$$;

-- Mirror Firestore isAgencyOwner(agencyId)
CREATE OR REPLACE FUNCTION public.is_agency_owner(p_agency_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.agency_profiles
    WHERE id = p_agency_id AND id = auth.uid()
  )
$$;

-- Mirror Firestore isAgencyStaff(agencyId)
CREATE OR REPLACE FUNCTION public.is_agency_staff(p_agency_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    LEFT JOIN public.sub_agent_profiles sa ON sa.id = p.id
    WHERE p.id = auth.uid() AND (
      (p.role = 'agency_owner' AND p.id = p_agency_id) OR
      (p.role = 'sub_agent'    AND sa.agency_id = p_agency_id)
    )
  )
$$;

-- Mirror Firestore adminHasPermission(perm)
CREATE OR REPLACE FUNCTION public.admin_has_permission(p TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT public.is_superadmin() OR EXISTS (
    SELECT 1 FROM public.admin_profiles
    WHERE id = auth.uid()
      AND (permissions @> ARRAY['*'] OR permissions @> ARRAY[p])
  )
$$;
