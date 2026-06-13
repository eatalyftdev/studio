/**
 * Supabase admin client — service-role client for server-side use.
 *
 * Exports:
 *   getAdminClient()  — returns the real client when env vars are set, null otherwise.
 *   supabaseAdmin     — lazy proxy: uses real client when configured, silent noop when not.
 *                       Used by payment-sync and other fire-and-forget server modules.
 *   isSupabaseAdminConfigured — boolean flag.
 *
 * Auth is handled by Firebase. Never call .auth.* on these clients.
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

// ── Noop fallback (used when Supabase is not configured) ─────────────────────

function noopQuery(): any {
  const q: any = {
    select:      () => q,
    insert:      () => Promise.resolve({ data: null, error: null }),
    update:      () => Promise.resolve({ error: null }),
    upsert:      () => Promise.resolve({ error: null }),
    delete:      () => Promise.resolve({ error: null }),
    eq:          () => q,
    neq:         () => q,
    in:          () => q,
    is:          () => q,
    order:       () => q,
    limit:       () => q,
    single:      () => Promise.resolve({ data: null, error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then:        (resolve: (v: any) => any) =>
                   Promise.resolve({ data: null, error: null }).then(resolve),
  };
  return q;
}

function noopStorage() {
  const bucket = () => ({
    upload:               () => Promise.resolve({ data: null, error: { message: 'Supabase not configured' } }),
    remove:               () => Promise.resolve({ data: null, error: null }),
    createSignedUrl:      () => Promise.resolve({ data: null, error: { message: 'Supabase not configured' } }),
    createSignedUploadUrl:() => Promise.resolve({ data: null, error: { message: 'Supabase not configured' } }),
    getPublicUrl:         (_path: string) => ({ data: { publicUrl: '' } }),
    list:                 () => Promise.resolve({ data: [], error: null }),
  });
  return { from: () => bucket() };
}

function noopAdmin() {
  return {
    from:    () => noopQuery(),
    storage: noopStorage(),
  };
}

/**
 * Lazy proxy — delegates to the real Supabase client when configured,
 * falls back to the noop when not. Safe to call in any server module.
 */
export const supabaseAdmin: any = new Proxy({} as any, {
  get(_target, prop) {
    const client = getAdminClient();
    const target = client ?? (noopAdmin() as any);
    const value = target[prop as string];
    return typeof value === 'function' ? value.bind(target) : value;
  },
});

export const isSupabaseAdminConfigured: boolean = !!(
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
);
