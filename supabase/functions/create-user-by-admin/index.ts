/**
 * EataLyft — Edge Function: create-user-by-admin
 *
 * Mirrors Firebase createDriverAction / createAgentAction / createUserAction etc.
 * Called from the Admin God Mode panel.
 *
 * Auth: Bearer JWT must belong to a profile with role admin or superadmin.
 * Method: POST
 * Body: {
 *   email: string
 *   password: string
 *   role: user_role
 *   first_name?: string
 *   last_name?: string
 *   phone?: string
 *   photo_url?: string
 *   // role-specific extras
 *   vehicle_type?: string
 *   vehicle_model?: string
 *   vehicle_plate?: string
 *   specialty?: string
 *   rate_per_hour?: number
 *   property_name?: string
 * }
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL            = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE   = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SUPABASE_ANON_KEY       = Deno.env.get('SUPABASE_ANON_KEY')!;

const PARTNER_ROLES = ['driver','agent','handyman','nanny','cleaner','hotel','vendor'];

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
      },
    });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  // ── Verify caller is admin ──────────────────────────────
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return json({ error: 'Missing authorization token' }, 401);
  }
  const callerToken = authHeader.replace('Bearer ', '');

  const callerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${callerToken}` } },
  });

  const { data: { user: caller }, error: authErr } = await callerClient.auth.getUser();
  if (authErr || !caller) return json({ error: 'Invalid token' }, 401);

  // Fetch caller's profile to check role
  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);
  const { data: callerProfile } = await adminClient
    .from('profiles')
    .select('role')
    .eq('id', caller.id)
    .single();

  if (!callerProfile || !['admin', 'superadmin'].includes(callerProfile.role)) {
    return json({ error: 'Forbidden: admin role required' }, 403);
  }

  // ── Parse body ──────────────────────────────────────────
  let body: Record<string, any>;
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body' }, 400); }

  const { email, password, role, first_name, last_name, phone, photo_url, ...extras } = body;

  if (!email || !password || !role) {
    return json({ error: 'email, password and role are required' }, 400);
  }

  const display_name = [first_name, last_name].filter(Boolean).join(' ') || email;

  try {
    // ── 1. Create auth user ─────────────────────────────
    const { data: newUser, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        role,
        display_name,
        first_name: first_name || '',
        last_name:  last_name  || '',
        phone:      phone      || '',
        photo_url:  photo_url  || '',
        created_by_admin: true,
      },
    });

    if (createErr) throw createErr;
    const uid = newUser.user!.id;

    // ── 2. Upsert profile (trigger creates it; we enrich it) ──
    await adminClient.from('profiles').upsert({
      id:               uid,
      email,
      role,
      display_name,
      first_name:       first_name  || '',
      last_name:        last_name   || '',
      phone:            phone       || '',
      photo_url:        photo_url   || '',
      status:           'active',
      created_by_admin: true,
    }, { onConflict: 'id' });

    // ── 3. Upsert role-specific extension row ──────────────
    if (role === 'driver') {
      await adminClient.from('driver_profiles').upsert({
        id:              uid,
        vehicle_type:   extras.vehicle_type  || 'car',
        vehicle_model:  extras.vehicle_model || '',
        vehicle_plate:  extras.vehicle_plate || '',
        account_status: 'active',
        is_available:   true,
        rating:         5.0,
        total_trips:    0,
      }, { onConflict: 'id' });

    } else if (role === 'agent') {
      await adminClient.from('agent_profiles').upsert({
        id:               uid,
        vehicle_type:    extras.vehicle_type  || 'bike',
        vehicle_model:   extras.vehicle_model || '',
        vehicle_plate:   extras.vehicle_plate || '',
        city:            extras.city          || '',
        account_status:  'active',
        is_available:    true,
        rating:          5.0,
        total_deliveries: 0,
      }, { onConflict: 'id' });

    } else if (role === 'handyman') {
      await adminClient.from('handyman_profiles').upsert({
        id:             uid,
        specialty:      extras.specialty     || 'General',
        skills:         extras.skills        || [],
        rate_per_hour:  extras.rate_per_hour || 0,
        address:        extras.address       || '',
        account_status: 'active',
        is_available:   true,
        rating:         0,
        total_jobs:     0,
      }, { onConflict: 'id' });

    } else if (role === 'nanny' || role === 'cleaner') {
      await adminClient.from('nanny_profiles').upsert({
        id:             uid,
        service_type:   role === 'cleaner' ? 'cleaning' : 'childcare',
        rate_per_hour:  extras.rate_per_hour || 0,
        address:        extras.address       || '',
        account_status: 'active',
        is_available:   true,
        rating:         0,
        total_jobs:     0,
      }, { onConflict: 'id' });

    } else if (role === 'hotel') {
      await adminClient.from('hotel_profiles').upsert({
        id:            uid,
        property_name: extras.property_name || display_name,
        address:       extras.address       || '',
        city:          extras.city          || '',
        status:        'active',
      }, { onConflict: 'id' });
    }

    // ── 4. Ensure wallet exists (trigger creates it; just confirm) ──
    await adminClient.from('wallets').upsert(
      { user_id: uid, balance: 0, points: 0, currency: 'XAF', currency_code: 'XAF', status: 'active' },
      { onConflict: 'user_id' }
    );

    // ── 4b. Per-currency balance mirror (XAF base) ──
    await adminClient.from('wallet_balances').upsert(
      {
        wallet_ref: uid, wallet_id: null, user_id: uid,
        currency_code: 'XAF', balance_minor: 0,
        total_credited_minor: 0, total_debited_minor: 0, is_frozen: false,
      },
      { onConflict: 'wallet_ref,currency_code' }
    );

    // ── 5. Generate & send welcome / password-reset link ──
    const { data: linkData } = await adminClient.auth.admin.generateLink({
      type: 'recovery',
      email,
    });

    // ── 6. Audit log ──────────────────────────────────────
    await adminClient.from('audit_logs').insert({
      action:      'user_created_by_admin',
      actor_id:    caller.id,
      target_id:   uid,
      target_type: 'user',
      details:     { role, email, created_by: callerProfile.role },
    });

    return json({ success: true, uid, welcome_link: linkData?.properties?.action_link || null });

  } catch (err: any) {
    console.error('[create-user-by-admin]', err);
    return json({ success: false, error: err.message }, 500);
  }
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
