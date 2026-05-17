/**
 * EataLyft — Superadmin Seed Script
 *
 * Creates the superadmin account via the Supabase Admin Auth API, then upserts
 * the profile (superadmin role, must_change_password=true) and wallet via pg.
 *
 * Run with:
 *   npm run seed
 */
import { Pool } from 'pg';
import { createClient } from '@supabase/supabase-js';
import WebSocket from 'ws';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const EMAIL    = 'superadmin@eatalyft.cm';
const PASSWORD = 'Admin@1234!';

async function seedSuperAdmin() {
  const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey   = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const dbUrl        = process.env.SUPABASE_DB_URL;

  if (!supabaseUrl || !serviceKey || !dbUrl) {
    console.error('❌  Missing env vars: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_DB_URL');
    process.exit(1);
  }

  const sb = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    // @ts-ignore — ws transport for Node.js
    realtime: { transport: WebSocket },
  });

  const pool = new Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });

  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  EataLyft — Seeding Superadmin');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  let uid: string;

  try {
    // ── 1. Check if auth user already exists ─────────────────
    const existing = await pool.query(
      `SELECT id FROM auth.users WHERE email = $1 AND deleted_at IS NULL LIMIT 1`,
      [EMAIL]
    );

    if (existing.rows.length > 0) {
      uid = existing.rows[0].id;
      console.log('⚠️   Auth user already exists — uid:', uid);

      // Reset password so the known credentials always work
      const { error: updateErr } = await sb.auth.admin.updateUserById(uid, {
        password: PASSWORD,
        email_confirm: true,
      });
      if (updateErr) {
        console.error('❌  Could not reset password:', updateErr.message);
      } else {
        console.log('✅  Password reset via Admin API');
      }
    } else {
      // ── 2. Create via GoTrue Admin API ───────────────────────
      const { data, error } = await sb.auth.admin.createUser({
        email:         EMAIL,
        password:      PASSWORD,
        email_confirm: true,
        user_metadata: {
          display_name:       'Super Admin',
          created_by_admin:   true,
          role:               'superadmin',
        },
      });

      if (error) {
        console.error('❌  Failed to create auth user:', error.message);
        console.error('');
        console.error('  Tip: The database trigger handle_new_auth_user() must');
        console.error('  include SET search_path = public. Run:');
        console.error('    npm run apply-migration');
        await pool.end();
        process.exit(1);
      }

      uid = data.user!.id;
      console.log('✅  Auth user created via Admin API:', uid);
    }

    // ── 3. Upsert profile (superadmin + must_change_password) ─
    await pool.query(
      `INSERT INTO public.profiles (id, email, role, display_name, status, must_change_password, created_at)
       VALUES ($1, $2, 'superadmin'::user_role, 'Super Admin', 'active'::account_status, true, NOW())
       ON CONFLICT (id) DO UPDATE SET
         role                = 'superadmin'::user_role,
         display_name        = 'Super Admin',
         status              = 'active'::account_status,
         must_change_password = true`,
      [uid, EMAIL]
    );
    console.log('✅  Profile upserted (role: superadmin, must_change_password: true)');

    // ── 4. Upsert wallet ─────────────────────────────────────
    await pool.query(
      `INSERT INTO public.wallets (user_id, balance, currency)
       VALUES ($1, 0, 'XAF')
       ON CONFLICT (user_id) DO NOTHING`,
      [uid]
    );
    console.log('✅  Wallet ready (0 XAF)');

    printSummary();
  } finally {
    await pool.end();
  }
}

function printSummary() {
  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  SUPERADMIN SEEDED SUCCESSFULLY');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Email    :', EMAIL);
  console.log('  Password :', PASSWORD);
  console.log('  Panel    : /admin/login');
  console.log('  ⚠️   Change your password on first login!');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
}

seedSuperAdmin().catch((e) => {
  console.error('❌  Seed failed:', e.message);
  process.exit(1);
});
