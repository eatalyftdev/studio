/**
 * EataLyft — Edge Function: wallet-operation
 *
 * Atomic, race-condition-safe wallet credit/debit.
 * Calls the update_wallet_balance Postgres RPC (SECURITY DEFINER).
 *
 * Auth: Bearer JWT must be valid (any authenticated user can credit/debit own wallet,
 *       but arbitrary uid requires admin).
 * Method: POST
 * Body: {
 *   user_id:      string    -- target wallet owner
 *   amount:       number    -- positive number
 *   type:         'credit' | 'debit'
 *   description:  string
 *   reference?:   string    -- e.g. order ID
 *   service?:     string    -- 'ride' | 'food' | 'parcel' | etc.
 * }
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL          = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SUPABASE_ANON_KEY     = Deno.env.get('SUPABASE_ANON_KEY')!;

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

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // ── Auth ────────────────────────────────────────────────
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Missing token' }, 401);

  const callerToken = authHeader.replace('Bearer ', '');
  const callerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${callerToken}` } },
  });

  const { data: { user: caller } } = await callerClient.auth.getUser();
  if (!caller) return json({ error: 'Invalid token' }, 401);

  // ── Parse body ──────────────────────────────────────────
  let body: {
    user_id: string;
    amount: number;
    type: 'credit' | 'debit';
    description: string;
    reference?: string;
    service?: string;
  };
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body' }, 400); }

  const { user_id, amount, type, description, reference, service } = body;

  if (!user_id || !amount || !type || !description) {
    return json({ error: 'user_id, amount, type, and description are required' }, 400);
  }

  if (!['credit', 'debit'].includes(type)) {
    return json({ error: 'type must be "credit" or "debit"' }, 400);
  }

  if (typeof amount !== 'number' || amount <= 0) {
    return json({ error: 'amount must be a positive number' }, 400);
  }

  // ── Authorization: caller must be admin OR operating on own wallet ──
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);

  if (caller.id !== user_id) {
    const { data: callerProfile } = await admin
      .from('profiles').select('role').eq('id', caller.id).single();

    if (!callerProfile || !['admin', 'superadmin'].includes(callerProfile.role)) {
      return json({ error: 'Forbidden: cannot modify another user\'s wallet' }, 403);
    }
  }

  try {
    // ── Call atomic RPC ─────────────────────────────────
    const { data, error } = await admin.rpc('update_wallet_balance', {
      p_user_id:    user_id,
      p_amount:     amount,
      p_type:       type,
      p_description: description,
      p_reference:  reference  || null,
      p_service:    service    || null,
    });

    if (error) throw error;

    return json({
      success:     true,
      new_balance: data?.new_balance,
      wallet_id:   data?.wallet_id,
    });

  } catch (err: any) {
    console.error('[wallet-operation]', err);
    const isInsufficient = err.message?.includes('Insufficient balance');
    return json({ success: false, error: err.message }, isInsufficient ? 422 : 500);
  }
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}
