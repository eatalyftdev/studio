'use client';

import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL  || '';
const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// ── Singleton browser client ────────────────────────────────────────────────
let _client: SupabaseClient | null = null;

function buildClient(): SupabaseClient {
  // Defer pwaStorage import so it only loads in the browser
  // (avoids SSR issues with IndexedDB)
  let storage: any =
    typeof window !== 'undefined' ? window.localStorage : undefined;

  // Attempt to use IndexedDB-backed storage for PWA reliability.
  // We import lazily; if it fails we fall back to localStorage above.
  if (typeof window !== 'undefined') {
    try {
      // Dynamic require so Next.js doesn't try to SSR it
      const { pwaStorage } = require('./pwa-storage');
      storage = pwaStorage;
    } catch {
      // stay with localStorage
    }
  }

  return createSupabaseClient(supabaseUrl, supabaseAnon, {
    auth: {
      storage,
      persistSession:     true,
      autoRefreshToken:   true,
      detectSessionInUrl: true,
      storageKey:         'eatalyft_auth_session',
      flowType:           'pkce',
    },
    global: {
      headers: {
        'x-app-version': process.env.NEXT_PUBLIC_APP_VERSION ?? '1.0.0',
      },
    },
  });
}

export function createClient(): SupabaseClient {
  if (!supabaseUrl || !supabaseAnon) return buildStubClient();
  if (!_client) _client = buildClient();
  return _client;
}

// ── Named singleton for convenience ────────────────────────────────────────
export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop: string) {
    const client = createClient();
    const val = (client as any)[prop];
    return typeof val === 'function' ? val.bind(client) : val;
  },
});

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnon);

// ── Stub client (no env vars configured) ────────────────────────────────────
const noopSubscription = { unsubscribe: () => {} };

function buildStubClient(): SupabaseClient {
  const stubAuth = {
    onAuthStateChange: (_cb: any) => ({ data: { subscription: noopSubscription } }),
    getSession:        () => Promise.resolve({ data: { session: null }, error: null }),
    getUser:           () => Promise.resolve({ data: { user: null }, error: null }),
    signInWithPassword:() => Promise.resolve({ data: { user: null, session: null }, error: { message: 'Supabase not configured' } }),
    signInWithOtp:     () => Promise.resolve({ data: {}, error: { message: 'Supabase not configured' } }),
    signUp:            () => Promise.resolve({ data: { user: null, session: null }, error: { message: 'Supabase not configured' } }),
    signOut:           () => Promise.resolve({ error: null }),
    resetPasswordForEmail: () => Promise.resolve({ data: {}, error: null }),
    updateUser:        () => Promise.resolve({ data: { user: null }, error: { message: 'Supabase not configured' } }),
  };

  const stubFrom = () => ({
    select: () => Promise.resolve({ data: [], error: null }),
    upsert: () => Promise.resolve({ data: null, error: null }),
    insert: () => Promise.resolve({ data: null, error: null }),
    delete: () => Promise.resolve({ data: null, error: null }),
    update: () => Promise.resolve({ data: null, error: null }),
    eq:     function() { return this; },
    single: function() { return Promise.resolve({ data: null, error: null }); },
    order:  function() { return this; },
    limit:  function() { return this; },
  });

  return new Proxy({} as SupabaseClient, {
    get(_t, p: string) {
      if (p === 'auth') return stubAuth;
      if (p === 'from') return stubFrom;
      if (p === 'channel') return () => ({ on: function() { return this; }, subscribe: () => {} });
      if (p === 'removeChannel') return () => {};
      if (p === 'rpc') return () => Promise.resolve({ data: null, error: null });
      return () => {};
    },
  });
}
