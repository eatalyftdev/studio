/**
 * EataLyft — Edge Function: delete-user-by-admin
 *
 * Mirrors the fixed deleteUserAction from admin-actions.ts.
 * Performs a full cascade wipe:
 *   wallet_transactions → wallets → role extension table → profiles → auth user
 *
 * Auth: Bearer JWT must belong to admin or superadmin.
 * Method: DELETE
 * Body: { uid: string }
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL          = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SUPABASE_ANON_KEY     = Deno.env.get('SUPABASE_ANON_KEY')!;

const ROLE_TABLE_MAP: Record<string, string> = {
  driver:      'driver_profiles',
  agent:       'agent_profiles',
  handyman:    'handyman_profiles',
  nanny:       'nanny_profiles',
  cleaner:     'nanny_profiles',
  hotel:       'hotel_profiles',
  vendor:      'vendor_profiles',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, content-type',
        'Access-Control-Allow-Methods': 'DELETE, POST, OPTIONS',
      },
    });
  }

  if (!['DELETE', 'POST'].includes(req.method)) {
    return json({ error: 'Method not allowed' }, 405);
  }

  // ── Verify caller is admin ──────────────────────────────
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Missing token' }, 401);

  const callerToken = authHeader.replace('Bearer ', '');
  const callerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${callerToken}` } },
  });

  const { data: { user: caller } } = await callerClient.auth.getUser();
  if (!caller) return json({ error: 'Invalid token' }, 401);

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);

  const { data: callerProfile } = await admin
    .from('profiles').select('role').eq('id', caller.id).single();

  if (!callerProfile || !['admin', 'superadmin'].includes(callerProfile.role)) {
    return json({ error: 'Forbidden: admin role required' }, 403);
  }

  // ── Parse body ──────────────────────────────────────────
  let body: { uid?: string };
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body' }, 400); }

  const { uid } = body;
  if (!uid) return json({ error: 'uid is required' }, 400);

  try {
    // ── 1. Look up target profile ────────────────────────
    const { data: target } = await admin
      .from('profiles').select('role, email').eq('id', uid).single();

    const targetRole = target?.role || 'customer';
    const targetEmail = target?.email || uid;

    // ── 2. Look up wallet ────────────────────────────────
    const { data: wallet } = await admin
      .from('wallets').select('id').eq('user_id', uid).single();

    // ── 3. Delete wallet transactions ────────────────────
    if (wallet) {
      await admin.from('wallet_transactions').delete().eq('wallet_id', wallet.id);
    }

    // ── 4. Delete wallet ─────────────────────────────────
    await admin.from('wallets').delete().eq('user_id', uid);

    // ── 5. Delete role extension row ─────────────────────
    const roleTable = ROLE_TABLE_MAP[targetRole];
    if (roleTable) {
      await admin.from(roleTable).delete().eq('id', uid);
    }

    // ── 6. Delete auth_sessions ──────────────────────────
    await admin.from('auth_sessions').delete().eq('user_id', uid);

    // ── 7. Delete core profile ───────────────────────────
    await admin.from('profiles').delete().eq('id', uid);

    // ── 8. Delete from Firebase Auth ─────────────────────
    const { error: authErr } = await admin.auth.admin.deleteUser(uid);
    if (authErr) {
      console.warn('[delete-user-by-admin] auth.deleteUser warning:', authErr.message);
    }

    // ── 9. Audit log ──────────────────────────────────────
    await admin.from('audit_logs').insert({
      action:      'user_deleted_by_admin',
      actor_id:    caller.id,
      target_id:   uid,
      target_type: 'user',
      details:     { role: targetRole, email: targetEmail, deleted_by: callerProfile.role },
    });

    return json({ success: true, uid });

  } catch (err: any) {
    console.error('[delete-user-by-admin]', err);
    return json({ success: false, error: err.message }, 500);
  }
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}
