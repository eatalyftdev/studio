/**
 * EataLyft — Edge Function: sync-settings
 *
 * Returns all app_settings rows as a flat key→value map.
 * Used by:
 *   - The Firebase→Supabase migration script
 *   - App boot (load all feature flags and config at startup)
 *   - Admin panel settings loader
 *
 * Auth: Bearer JWT of any authenticated user (settings are public-read by RLS).
 *       A `?admin=1` query param returns the full rows including description and updated_at
 *       (requires admin role).
 * Method: GET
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
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
      },
    });
  }

  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);

  // ── Auth ────────────────────────────────────────────────
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Missing token' }, 401);

  const callerToken = authHeader.replace('Bearer ', '');
  const callerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${callerToken}` } },
  });

  const { data: { user: caller } } = await callerClient.auth.getUser();
  if (!caller) return json({ error: 'Invalid token' }, 401);

  const url = new URL(req.url);
  const wantAdminView = url.searchParams.get('admin') === '1';

  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);

  // ── Check admin if requested ──────────────────────────
  if (wantAdminView) {
    const { data: profile } = await adminClient
      .from('profiles').select('role').eq('id', caller.id).single();

    if (!profile || !['admin', 'superadmin'].includes(profile.role)) {
      return json({ error: 'Forbidden: admin role required for full view' }, 403);
    }

    const { data: rows, error } = await adminClient
      .from('app_settings')
      .select('key, value, description, updated_by, updated_at')
      .order('key');

    if (error) throw error;

    return json({ success: true, settings: rows });
  }

  // ── Standard flat map for app boot ──────────────────
  const { data: rows, error } = await adminClient
    .from('app_settings')
    .select('key, value')
    .order('key');

  if (error) {
    console.error('[sync-settings]', error);
    return json({ success: false, error: error.message }, 500);
  }

  // Flatten JSONB values: if value is a primitive JSON type, unwrap it
  const flat: Record<string, any> = {};
  for (const row of rows ?? []) {
    const v = row.value;
    // JSONB scalars come back as JS primitives already via the client
    flat[row.key] = v;
  }

  return json({ success: true, settings: flat });
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}
