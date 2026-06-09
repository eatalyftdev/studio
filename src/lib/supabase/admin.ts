/**
 * Supabase admin client — service-role client for server-side use.
 * Returns null when NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY are absent
 * so callers can return a 503 rather than crashing.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let _adminClient: SupabaseClient | null = null;

export function getAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  if (_adminClient) return _adminClient;
  _adminClient = createClient(url, key, {
    auth: {
      autoRefreshToken:   false,
      persistSession:     false,
      detectSessionInUrl: false,
    },
  });
  return _adminClient;
}

function noopAdmin(): any {
  const q: any = {
    select:      () => q,
    insert:      () => Promise.resolve({ data: null, error: null }),
    update:      () => Promise.resolve({ error: null }),
    upsert:      () => Promise.resolve({ error: null }),
    delete:      () => Promise.resolve({ error: null }),
    eq:          () => q,
    neq:         () => q,
    single:      () => Promise.resolve({ data: null, error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
  };
  return {
    from: () => q,
    auth: {
      admin: {
        createUser:   () => Promise.resolve({ data: { user: null }, error: null }),
        deleteUser:   () => Promise.resolve({ error: null }),
        generateLink: () => Promise.resolve({ data: null }),
      },
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
    },
  };
}

export const supabaseAdmin: any = new Proxy({} as any, {
  get(_target, prop, receiver) {
    return Reflect.get(noopAdmin(), prop, receiver);
  },
});

export const isSupabaseAdminConfigured = false;
