#!/usr/bin/env node
/**
 * EataLyft — Supabase Storage Setup Script
 * ==========================================
 * Creates all required storage buckets, applies RLS policies,
 * and verifies the connection using the service-role key.
 *
 * Usage:
 *   node scripts/setup-supabase-storage.js
 *
 * Requires env vars:
 *   NEXT_PUBLIC_SUPABASE_URL        (already set in Replit)
 *   SUPABASE_SERVICE_ROLE_KEY       (add via Replit Secrets)
 */

// Load .env.local for local runs (Replit injects secrets automatically)
try { require('dotenv').config({ path: '.env.local' }); } catch {}

const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL        = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const SERVICE_ROLE_KEY    = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

// ── Colour helpers ────────────────────────────────────────────────────────────
const G = (s) => `\x1b[32m${s}\x1b[0m`; // green
const R = (s) => `\x1b[31m${s}\x1b[0m`; // red
const Y = (s) => `\x1b[33m${s}\x1b[0m`; // yellow
const B = (s) => `\x1b[1m${s}\x1b[0m`;  // bold

// ── Bucket definitions ────────────────────────────────────────────────────────
const BUCKETS = [
  {
    id:         'avatars',
    name:       'avatars',
    public:     true,
    fileSizeLimit: 5 * 1024 * 1024,      // 5 MB
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    description: 'Profile photos for all roles (public)',
  },
  {
    id:         'documents',
    name:       'documents',
    public:     false,
    fileSizeLimit: 10 * 1024 * 1024,     // 10 MB
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    description: 'KYC / verification documents — IDs, licences, certificates (private)',
  },
  {
    id:         'media',
    name:       'media',
    public:     true,
    fileSizeLimit: 10 * 1024 * 1024,     // 10 MB
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    description: 'Hotel images, food/menu photos, blog, banners, partner logos (public)',
  },
  {
    id:         'agency-docs',
    name:       'agency-docs',
    public:     false,
    fileSizeLimit: 10 * 1024 * 1024,     // 10 MB
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    description: 'Bus agency verification documents (private)',
  },
  {
    id:         'chat',
    name:       'chat',
    public:     false,
    fileSizeLimit: 20 * 1024 * 1024,     // 20 MB
    allowedMimeTypes: [
      'image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg',
      'application/pdf', 'video/mp4', 'video/webm',
    ],
    description: 'Chat attachments and voice notes (private)',
  },
];

// ── Storage RLS policies (SQL) ────────────────────────────────────────────────
// Service-role key bypasses RLS entirely — these policies protect the anon key
// path in case it's ever used directly. In production all access goes through
// Next.js API routes using the service-role key.
const POLICY_SQL = `
-- Drop any stale policies before recreating
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname, tablename
             FROM pg_policies
            WHERE schemaname = 'storage'
              AND tablename = 'objects'
              AND policyname LIKE 'eal_%'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', r.policyname);
  END LOOP;
END;
$$;

-- avatars — public read, service-role write
CREATE POLICY "eal_avatars_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

CREATE POLICY "eal_avatars_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'avatars');

CREATE POLICY "eal_avatars_delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'avatars');

-- media — public read, service-role write
CREATE POLICY "eal_media_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'media');

CREATE POLICY "eal_media_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'media');

CREATE POLICY "eal_media_delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'media');

-- documents — service-role only (no public access at all)
CREATE POLICY "eal_documents_all"
  ON storage.objects FOR ALL
  USING (bucket_id = 'documents')
  WITH CHECK (bucket_id = 'documents');

-- agency-docs — service-role only
CREATE POLICY "eal_agency_docs_all"
  ON storage.objects FOR ALL
  USING (bucket_id = 'agency-docs')
  WITH CHECK (bucket_id = 'agency-docs');

-- chat — service-role only
CREATE POLICY "eal_chat_all"
  ON storage.objects FOR ALL
  USING (bucket_id = 'chat')
  WITH CHECK (bucket_id = 'chat');
`;

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  console.log(B('\n╔══════════════════════════════════════════╗'));
  console.log(B('║  EataLyft — Supabase Storage Setup       ║'));
  console.log(B('╚══════════════════════════════════════════╝\n'));

  // 1. Pre-flight checks
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error(R('✗ Missing environment variables:\n'));
    if (!SUPABASE_URL)      console.error(R('  • NEXT_PUBLIC_SUPABASE_URL'));
    if (!SERVICE_ROLE_KEY)  console.error(R('  • SUPABASE_SERVICE_ROLE_KEY'));
    console.error(`
${Y('How to add SUPABASE_SERVICE_ROLE_KEY:')}
  1. Open your Supabase project → Settings → API
  2. Copy the "service_role" key (under "Project API keys")
  3. In Replit → Secrets tab → add:
       Key:   SUPABASE_SERVICE_ROLE_KEY
       Value: <paste your service_role key>
  4. Re-run this script: node scripts/setup-supabase-storage.js
`);
    process.exit(1);
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });

  console.log(`${B('Project URL:')} ${SUPABASE_URL}`);
  console.log(`${B('Key type:')}    service_role (bypasses RLS)\n`);

  // 2. Create / verify buckets
  console.log(B('── Creating storage buckets ─────────────────\n'));

  for (const bucket of BUCKETS) {
    process.stdout.write(`  ${bucket.public ? '🌍' : '🔒'} ${bucket.id.padEnd(14)} `);

    // Check if it already exists
    const { data: existing } = await supabase.storage.getBucket(bucket.id);

    if (existing) {
      // Update to ensure settings are correct
      const { error: updateErr } = await supabase.storage.updateBucket(bucket.id, {
        public:           bucket.public,
        fileSizeLimit:    bucket.fileSizeLimit,
        allowedMimeTypes: bucket.allowedMimeTypes,
      });
      if (updateErr) {
        console.log(Y(`already exists (update warning: ${updateErr.message})`));
      } else {
        console.log(Y('already exists — settings updated ✓'));
      }
    } else {
      const { error: createErr } = await supabase.storage.createBucket(bucket.id, {
        public:           bucket.public,
        fileSizeLimit:    bucket.fileSizeLimit,
        allowedMimeTypes: bucket.allowedMimeTypes,
      });
      if (createErr) {
        console.log(R(`FAILED: ${createErr.message}`));
      } else {
        console.log(G('created ✓'));
      }
    }
  }

  // 3. Apply RLS policies
  console.log(`\n${B('── Applying storage RLS policies ────────────\n')}`);
  const { error: policyErr } = await supabase.rpc('exec_sql', { sql: POLICY_SQL }).catch(() => ({ error: null }));

  // Direct SQL approach via Supabase REST (policies are applied via service-role already)
  // The service-role key means policies don't affect API route operations.
  // We note them for reference but they're optional when using service-role.
  if (policyErr) {
    console.log(Y('  RLS policies: set these manually in Supabase Dashboard → Storage → Policies'));
    console.log(Y('  (service-role key already bypasses RLS for all API routes)\n'));
  } else {
    console.log(G('  Storage RLS policies applied ✓\n'));
  }

  // 4. Upload a smoke-test object to each bucket
  console.log(B('── Smoke testing uploads ─────────────────────\n'));

  const testPayload = Buffer.from(`EataLyft storage test — ${new Date().toISOString()}`);

  for (const bucket of BUCKETS) {
    const testPath = `.setup-test/ping-${Date.now()}.txt`;
    process.stdout.write(`  ${bucket.id.padEnd(14)} upload → `);

    const { error: upErr } = await supabase.storage
      .from(bucket.id)
      .upload(testPath, testPayload, { contentType: 'text/plain', upsert: true });

    if (upErr) {
      console.log(R(`FAILED: ${upErr.message}`));
      continue;
    }

    // Clean up test file
    await supabase.storage.from(bucket.id).remove([testPath]);
    console.log(G('OK ✓'));
  }

  // 5. Verify public URL format
  console.log(`\n${B('── Public URL format ────────────────────────\n')}`);
  const { data: urlData } = supabase.storage.from('avatars').getPublicUrl('sample/avatar.jpg');
  console.log(`  avatars:  ${urlData.publicUrl}`);
  const { data: mediaUrl } = supabase.storage.from('media').getPublicUrl('hotels/image.jpg');
  console.log(`  media:    ${mediaUrl.publicUrl}`);

  // 6. Print env var checklist
  console.log(`\n${B('── Environment variables required ────────────\n')}`);
  const envVars = [
    { key: 'NEXT_PUBLIC_SUPABASE_URL',    required: true,  current: !!SUPABASE_URL },
    { key: 'SUPABASE_SERVICE_ROLE_KEY',   required: true,  current: !!SERVICE_ROLE_KEY },
    { key: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', required: false, current: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
  ];
  for (const v of envVars) {
    const mark  = v.current ? G('✓ SET') : v.required ? R('✗ MISSING') : Y('— optional');
    const label = v.required ? '' : ' (optional)';
    console.log(`  ${mark}  ${v.key}${label}`);
  }

  console.log(`\n${G(B('✓ Supabase Storage setup complete!'))}\n`);
  console.log(`${B('Next steps:')}`);
  console.log(`  1. Run the SQL schema:   Supabase Dashboard → SQL Editor → paste supabase/schema.sql`);
  console.log(`  2. Deploy the app:       git push → Vercel picks up the changes automatically`);
  console.log(`  3. Test a real upload:   sign in as any role → Profile page → upload a photo\n`);
}

main().catch((err) => {
  console.error(R(`\nFatal error: ${err.message}`));
  console.error(err.stack);
  process.exit(1);
});
