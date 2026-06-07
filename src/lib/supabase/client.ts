'use client';

import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL  || '';
const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// ── Local-storage clearing (no auth.service import — avoids circular dep) ───
function clearAllLocalAuthKeys(): void {
  if (typeof window === 'undefined') return;

  const toRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (
      key && (
        key.startsWith('eatalyft_auth') ||
        key.startsWith('sb-') ||
        key.startsWith('supabase.auth')
      )
    ) toRemove.push(key);
  }
  toRemove.forEach(k => localStorage.removeItem(k));

  // Also clear IndexedDB-backed store if available
  try {
    const { openDB } = require('idb');
    openDB('eatalyft_auth', 1).then((db: any) => {
      db.clear('session').catch(() => {});
    });
  } catch { /* ignore */ }
}

// ── Singleton browser client ──────────────────────────────────────────────────
let _client: SupabaseClient | null = null;
let _listenerAttached = false;

function buildClient(): SupabaseClient {
  // Defer pwaStorage import — IndexedDB is browser-only
  let storage: any =
    typeof window !== 'undefined' ? window.localStorage : undefined;

  if (typeof window !== 'undefined') {
    try {
      const { pwaStorage } = require('./pwa-storage');
      storage = pwaStorage;
    } catch {
      // stay with localStorage
    }
  }

  const client = createSupabaseClient(supabaseUrl, supabaseAnon, {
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

  // ── Global auth state listener ─────────────────────────────────────────
  // Runs on every tab / device that has the client open.
  // When Supabase broadcasts SIGNED_OUT (logout from ANY device via Realtime),
  // this clears the stale local token so the second client stops firing 403s.
  if (typeof window !== 'undefined' && !_listenerAttached) {
    _listenerAttached = true;

    client.auth.onAuthStateChange((event, _session) => {
      if (event === 'SIGNED_OUT') {
        // Wipe stale token from this tab/device immediately
        clearAllLocalAuthKeys();

        // Dispatch a custom DOM event so React components can react
        // (e.g. redirect to login) without a hard dependency on this file
        window.dispatchEvent(new CustomEvent('eatalyft:signed-out'));
      }

      if (event === 'TOKEN_REFRESHED') {
        // Supabase rotated the token — nothing to do, storage is updated automatically
      }
    });
  }

  return client;
}

export function createClient(): SupabaseClient {
  if (!supabaseUrl || !supabaseAnon) return buildStubClient();
  if (!_client) _client = buildClient();
  return _client;
}

// ── Named singleton ───────────────────────────────────────────────────────────
export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop: string) {
    const client = createClient();
    const val = (client as any)[prop];
    return typeof val === 'function' ? val.bind(client) : val;
  },
});

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnon);

// ── Stub client (no env vars) ─────────────────────────────────────────────────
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
