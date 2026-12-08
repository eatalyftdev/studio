/**
 * Supabase browser client.
 * Uses NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY.
 * Auth is handled by Firebase. Never call supabase.auth.* from here.
 * Degrades gracefully when env vars are missing (returns noop client).
 */
import { createClient as _createClient, type SupabaseClient } from '@supabase/supabase-js';

let _browserClient: SupabaseClient | null = null;

export function createBrowserClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) {
    return makeNoopClient();
  }
  if (_browserClient) return _browserClient;
  _browserClient = _createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  return _browserClient;
}

/** Backward-compatible alias for `import { createClient }` calls. */
export const createClient = createBrowserClient;

export const supabase: SupabaseClient = new Proxy({} as any, {
  get(_target, prop, receiver) {
    const client = createBrowserClient();
    const value = client[prop as string];
    return typeof value === 'function' ? value.bind(client) : value;
  },
  set() { return true; },
});

export const isSupabaseConfigured: boolean = !!(
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
);

/* ── Noop fallback when env vars are missing ───────────────────────────── */

function noopQuery(): any {
  const q: any = {
    select: () => q,
    insert: () => q,
    update: () => q,
    upsert: () => q,
    delete: () => q,
    eq: () => q,
    neq: () => q,
    in: () => q,
    not: () => q,
    is: () => q,
    contains: () => q,
    order: () => q,
    limit: () => q,
    range: () => q,
    single: () => Promise.resolve({ data: null, error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then: (resolve: (v: any) => any) =>
      Promise.resolve({ data: null, error: null }).then(resolve),
  };
  return q;
}

function makeNoopClient(): SupabaseClient {
  return {
    from: () => noopQuery(),
    channel: (_name: string) => ({
      on: () => ({ subscribe: () => ({}) }),
      subscribe: () => ({}),
    }),
    removeChannel: () => Promise.resolve(),
    rpc: () => Promise.resolve({ data: null, error: null }),
    storage: {
      from: () => ({
        upload: () => Promise.resolve({ data: null, error: null }),
        getPublicUrl: () => ({ data: { publicUrl: '' } }),
      }),
    },
    auth: {
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
      signOut: () => Promise.resolve({ error: null }),
    },
  } as unknown as SupabaseClient;
}
