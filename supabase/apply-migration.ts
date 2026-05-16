/**
 * EataLyft — Apply migration 009 directly via Supabase service role.
 * Use this instead of `npx supabase db push` when the CLI is not linked.
 *
 * Run with:
 *   npx ts-node supabase/apply-migration.ts
 *
 * Requires in environment:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 */

import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const MIGRATION_SQL = `
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

ALTER TABLE public.profiles
  ALTER COLUMN must_change_password SET DEFAULT FALSE;
`;

async function applyMigration() {
  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Applying migration 009...');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('❌  Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  const { error } = await supabaseAdmin.rpc('exec_sql' as any, { sql: MIGRATION_SQL }).catch(() => ({ error: { message: 'rpc_not_available' } }));

  if (error) {
    // exec_sql RPC not available — fall back to direct REST query via pg
    console.log('   RPC unavailable — applying via pg pool...');
    try {
      const { Pool } = await import('pg');
      const pool = new Pool({
        connectionString: process.env.SUPABASE_DB_URL,
        ssl: { rejectUnauthorized: false },
      });
      await pool.query(MIGRATION_SQL);
      await pool.end();
      console.log('✅  Migration applied via direct PostgreSQL connection.');
    } catch (pgErr: any) {
      console.error('❌  Migration failed:', pgErr.message);
      console.log('');
      console.log('  Manual alternative — paste this into your Supabase SQL editor:');
      console.log('  https://supabase.com/dashboard/project/_/sql');
      console.log('');
      console.log(MIGRATION_SQL);
      process.exit(1);
    }
  } else {
    console.log('✅  Migration applied via RPC.');
  }

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Done! Now run: npx ts-node supabase/seed.ts');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
}

applyMigration();
