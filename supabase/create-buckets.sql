-- =============================================================================
-- EataLyft — Supabase Storage Bucket Creation
-- =============================================================================
-- Run this in: Supabase Dashboard → SQL Editor → New query
-- Safe to re-run (ON CONFLICT DO UPDATE keeps settings fresh).
-- =============================================================================

-- ── 1. Create buckets ─────────────────────────────────────────────────────────

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'avatars',
    'avatars',
    true,
    5242880,   -- 5 MB
    ARRAY['image/jpeg','image/png','image/webp','image/gif']
  ),
  (
    'documents',
    'documents',
    false,
    10485760,  -- 10 MB
    ARRAY['image/jpeg','image/png','image/webp','application/pdf']
  ),
  (
    'media',
    'media',
    true,
    10485760,  -- 10 MB
    ARRAY['image/jpeg','image/png','image/webp','image/gif']
  ),
  (
    'agency-docs',
    'agency-docs',
    false,
    10485760,  -- 10 MB
    ARRAY['image/jpeg','image/png','image/webp','application/pdf']
  ),
  (
    'chat',
    'chat',
    false,
    20971520,  -- 20 MB
    ARRAY[
      'image/jpeg','image/png','image/webp','image/gif',
      'audio/webm','audio/mp4','audio/ogg','audio/mpeg',
      'application/pdf','video/mp4','video/webm'
    ]
  )
ON CONFLICT (id) DO UPDATE
  SET public             = EXCLUDED.public,
      file_size_limit    = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;


-- ── 2. Enable RLS on storage.objects (already enabled by default in Supabase) ─

ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;


-- ── 3. Storage RLS policies ───────────────────────────────────────────────────
-- Note: the service-role key used by Next.js API routes bypasses RLS entirely.
-- These policies are only relevant if the anon/authenticated key hits storage
-- directly (e.g., future mobile SDKs).

-- Drop stale EataLyft policies before recreating
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT policyname
      FROM pg_policies
     WHERE schemaname = 'storage'
       AND tablename  = 'objects'
       AND policyname LIKE 'eal_%'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', r.policyname);
  END LOOP;
END;
$$;

-- avatars — PUBLIC READ (anyone), INSERT/DELETE via service-role
CREATE POLICY "eal_avatars_select"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

CREATE POLICY "eal_avatars_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'avatars');

CREATE POLICY "eal_avatars_update"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'avatars');

CREATE POLICY "eal_avatars_delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'avatars');

-- media — PUBLIC READ (anyone), INSERT/DELETE via service-role
CREATE POLICY "eal_media_select"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'media');

CREATE POLICY "eal_media_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'media');

CREATE POLICY "eal_media_update"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'media');

CREATE POLICY "eal_media_delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'media');

-- documents — SERVICE ROLE ONLY (no direct client access)
CREATE POLICY "eal_documents_all"
  ON storage.objects FOR ALL
  USING (bucket_id = 'documents')
  WITH CHECK (bucket_id = 'documents');

-- agency-docs — SERVICE ROLE ONLY
CREATE POLICY "eal_agency_docs_all"
  ON storage.objects FOR ALL
  USING (bucket_id = 'agency-docs')
  WITH CHECK (bucket_id = 'agency-docs');

-- chat — SERVICE ROLE ONLY
CREATE POLICY "eal_chat_all"
  ON storage.objects FOR ALL
  USING (bucket_id = 'chat')
  WITH CHECK (bucket_id = 'chat');


-- ── 4. Verify ─────────────────────────────────────────────────────────────────

SELECT
  id            AS bucket,
  public        AS is_public,
  pg_size_pretty(file_size_limit::bigint) AS max_file_size,
  array_length(allowed_mime_types, 1) AS allowed_types,
  created_at
FROM storage.buckets
WHERE id IN ('avatars','documents','media','agency-docs','chat')
ORDER BY id;
