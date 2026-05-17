/**
 * EataLyft — Apply migration 009 directly via Supabase / pg pool.
 * Use this instead of `npx supabase db push` when the CLI is not linked.
 *
 * Run with:
 *   npx tsx supabase/apply-migration.ts
 */
import { getSupabaseAdmin } from '../scripts/supabase-client';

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

  // Try direct pg connection via SUPABASE_DB_URL
  if (process.env.SUPABASE_DB_URL) {
    try {
      const { Pool } = await import('pg');
      const pool = new Pool({
        connectionString: process.env.SUPABASE_DB_URL,
        ssl: { rejectUnauthorized: false },
      });
      await pool.query(MIGRATION_SQL);
      await pool.end();
      console.log('✅  Migration applied via direct PostgreSQL connection.');
      printDone();
      return;
    } catch (pgErr: any) {
      console.warn('   pg fallback failed:', pgErr.message);
    }
  }

  // Fallback: print SQL for manual paste
  console.log('');
  console.log('  SUPABASE_DB_URL not set — paste this into your Supabase SQL editor:');
  console.log('  https://supabase.com/dashboard/project/_/sql');
  console.log('');
  console.log(MIGRATION_SQL);

  // Still try via Supabase client as last resort
  try {
    const sb = getSupabaseAdmin();
    const { error } = await (sb as any).rpc('exec_sql', { sql: MIGRATION_SQL });
    if (!error) {
      console.log('✅  Migration applied via RPC.');
      printDone();
    }
  } catch {
    // silent — user must apply manually
  }
}

function printDone() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Done! Now run: npx tsx supabase/seed.ts');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
}

applyMigration();
