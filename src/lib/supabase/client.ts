import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL  || '';
const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

let _client: SupabaseClient | null = null;

function getClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnon) return null;
  if (_client) return _client;
  _client = createClient(supabaseUrl, supabaseAnon, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'eal-auth',
    },
    realtime: {
      params: { eventsPerSecond: 10 },
    },
  });
  return _client;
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
  admin: {
    createUser: () => Promise.resolve({ data: { user: null }, error: { message: 'Supabase not configured' } }),
    deleteUser: () => Promise.resolve({ error: null }),
    generateLink: () => Promise.resolve({ data: null, error: null }),
  },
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
    const client = getClient();
    if (!client) {
      if (prop === 'auth') return stubAuth;
      if (prop === 'from') return stubFrom;
      if (prop === 'channel') return stubChannel;
      if (prop === 'removeChannel') return () => {};
      if (prop === 'rpc') return () => Promise.resolve({ data: null, error: null });
      return () => {};
    }
    const val = (client as any)[prop];
    return typeof val === 'function' ? val.bind(client) : val;
  },
});

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnon);
