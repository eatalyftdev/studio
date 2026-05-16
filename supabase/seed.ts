/**
 * EataLyft — Superadmin Seed Script
 *
 * Run once after migrations are applied:
 *   npx ts-node supabase/seed.ts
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

const EMAIL    = 'superadmin@eatalyft.cm';
const PASSWORD = 'Admin@1234!';

async function seedSuperAdmin() {
  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  EataLyft — Seeding Superadmin');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('❌  Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  // 1. Check if already exists — never duplicate
  const { data: existing, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
  if (listErr) {
    console.error('❌  Could not list users:', listErr.message);
    process.exit(1);
  }

  const alreadyExists = existing.users.find((u) => u.email === EMAIL);

  if (alreadyExists) {
    console.log('⚠️   Superadmin auth user already exists — syncing profile only.');
    const { error: upsertErr } = await supabaseAdmin.from('profiles').upsert(
      {
        id: alreadyExists.id,
        email: EMAIL,
        role: 'superadmin',
        display_name: 'Super Admin',
        status: 'active',
        must_change_password: false,
        created_by_admin: true,
      },
      { onConflict: 'id' }
    );
    if (upsertErr) console.warn('   Profile upsert warning:', upsertErr.message);
    else console.log('✅  Profile synced.');
    printSummary(false);
    return;
  }

  // 2. Create auth user (pre-confirmed, bypasses email confirmation)
  const { data, error: createErr } = await supabaseAdmin.auth.admin.createUser({
    email: EMAIL,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: {
      role: 'superadmin',
      display_name: 'Super Admin',
      created_by_admin: true,
    },
  });

  if (createErr || !data.user) {
    console.error('❌  Failed to create auth user:', createErr?.message);
    process.exit(1);
  }

  const uid = data.user.id;
  console.log('✅  Auth user created:', uid);

  // 3. Insert profile row
  const { error: profileErr } = await supabaseAdmin.from('profiles').insert({
    id: uid,
    email: EMAIL,
    role: 'superadmin',
    display_name: 'Super Admin',
    status: 'active',
    must_change_password: true,
    created_by_admin: true,
    created_at: new Date().toISOString(),
  });

  if (profileErr) {
    console.error('❌  Profile insert failed:', profileErr.message);
    process.exit(1);
  }
  console.log('✅  Profile created with must_change_password = true');

  // 4. Create wallet (keeps system consistent)
  const { error: walletErr } = await supabaseAdmin.from('wallets').insert({
    user_id: uid,
    balance: 0,
    currency: 'XAF',
  });
  if (walletErr) console.warn('   Wallet insert warning (may already exist):', walletErr.message);
  else console.log('✅  Wallet created (0 XAF)');

  printSummary(true);
}

function printSummary(firstTime: boolean) {
  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  SUPERADMIN SEEDED SUCCESSFULLY');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Email    :', EMAIL);
  console.log('  Password :', PASSWORD);
  console.log('  Panel    : /admin/login');
  if (firstTime) {
    console.log('  ⚠️   You will be redirected to /admin/change-password on first login.');
    console.log('       Set a strong password before accessing the admin panel.');
  }
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
}

seedSuperAdmin();
