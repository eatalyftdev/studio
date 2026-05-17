/**
 * EataLyft — Superadmin Seed Script
 *
 * Bypasses the GoTrue Admin API (which fails due to a trigger cast bug that
 * is fixed separately) and inserts directly into auth.users + auth.identities
 * via the pg pool, then upserts the profile and wallet rows.
 *
 * Run with:
 *   npm run seed
 */
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const EMAIL    = 'superadmin@eatalyft.cm';
const PASSWORD = 'Admin@1234!';

async function seedSuperAdmin() {
  const dbUrl = process.env.SUPABASE_DB_URL;
  if (!dbUrl) {
    console.error('❌  SUPABASE_DB_URL is required for direct seeding.');
    console.error('   Add it to .env.local:  SUPABASE_DB_URL=postgresql://postgres:...@db.<ref>.supabase.co:5432/postgres');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });

  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  EataLyft — Seeding Superadmin');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  try {
    // ── 1. Check if already exists ─────────────────────────
    const existing = await pool.query(
      `SELECT id FROM auth.users WHERE email = $1 LIMIT 1`,
      [EMAIL]
    );

    let uid: string;

    if (existing.rows.length > 0) {
      uid = existing.rows[0].id;
      console.log('⚠️   Auth user already exists — uid:', uid);
    } else {
      // ── 2. Hash the password ──────────────────────────────
      uid = randomUUID();
      const passwordHash = await bcrypt.hash(PASSWORD, 12);
      console.log('✅  Password hashed');

      // ── 3. Insert auth user directly ─────────────────────
      await pool.query(
        `INSERT INTO auth.users (
          id, aud, role, email, encrypted_password,
          email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
          is_super_admin, created_at, updated_at, is_sso_user, is_anonymous
        ) VALUES (
          $1, 'authenticated', 'authenticated', $2, $3,
          NOW(), '{"provider":"email","providers":["email"]}'::jsonb,
          '{"display_name":"Super Admin","created_by_admin":true}'::jsonb,
          false, NOW(), NOW(), false, false
        )`,
        [uid, EMAIL, passwordHash]
      );
      console.log('✅  Auth user created:', uid);

    }

    // ── 4. Upsert auth identity (required for email login) ───
    const identityData = JSON.stringify({ sub: uid, email: EMAIL });
    await pool.query(
      `INSERT INTO auth.identities (
        provider_id, user_id, identity_data, provider,
        last_sign_in_at, created_at, updated_at
      ) VALUES (
        $1, $2, $3::jsonb, 'email', NOW(), NOW(), NOW()
      ) ON CONFLICT (provider_id, provider) DO NOTHING`,
      [EMAIL, uid, identityData]
    );
    console.log('✅  Auth identity ready');

    // ── 5. Upsert profile ────────────────────────────────────
    await pool.query(
      `INSERT INTO public.profiles (id, email, role, display_name, status, must_change_password, created_at)
       VALUES ($1, $2, 'superadmin'::user_role, 'Super Admin', 'active'::account_status, true, NOW())
       ON CONFLICT (id) DO UPDATE SET
         role = 'superadmin'::user_role,
         display_name = 'Super Admin',
         status = 'active'::account_status,
         must_change_password = true`,
      [uid, EMAIL]
    );
    console.log('✅  Profile upserted (role: superadmin, must_change_password: true)');

    // ── 6. Upsert wallet ─────────────────────────────────────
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
