import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL  || '';
const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export function createClient(): SupabaseClient {
  return createBrowserClient(supabaseUrl, supabaseAnon);
}

const noopSubscription = { unsubscribe: () => {} };

const stubAuth = {
  onAuthStateChange: (_event: any, _session: any) => ({ data: { subscription: noopSubscription } }),
  getSession: () => Promise.resolve({ data: { session: null }, error: null }),
  getUser: () => Promise.resolve({ data: { user: null }, error: null }),
  signInWithPassword: () => Promise.resolve({ data: { user: null, session: null }, error: { message: 'Supabase not configured' } }),
  signInWithOtp: () => Promise.resolve({ data: {}, error: { message: 'Supabase not configured' } }),
  signUp: () => Promise.resolve({ data: { user: null, session: null }, error: { message: 'Supabase not configured' } }),
  signOut: () => Promise.resolve({ error: null }),
  resetPasswordForEmail: () => Promise.resolve({ data: {}, error: null }),
  updateUser: () => Promise.resolve({ data: { user: null }, error: { message: 'Supabase not configured' } }),
};

const stubFrom = () => ({
  select: () => Promise.resolve({ data: [], error: null }),
  upsert: () => Promise.resolve({ data: null, error: null }),
  insert: () => Promise.resolve({ data: null, error: null }),
  delete: () => Promise.resolve({ data: null, error: null }),
  update: () => Promise.resolve({ data: null, error: null }),
  eq: function() { return this; },
  single: function() { return Promise.resolve({ data: null, error: null }); },
  order: function() { return this; },
  limit: function() { return this; },
});

const stubChannel = () => ({
  on: function() { return this; },
  subscribe: () => {},
});

export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop: string) {
    if (!supabaseUrl || !supabaseAnon) {
      if (prop === 'auth') return stubAuth;
      if (prop === 'from') return stubFrom;
      if (prop === 'channel') return stubChannel;
      if (prop === 'removeChannel') return () => {};
      if (prop === 'rpc') return () => Promise.resolve({ data: null, error: null });
      return () => {};
    }
    const client = createClient();
    const val = (client as any)[prop];
    return typeof val === 'function' ? val.bind(client) : val;
  },
});

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnon);
