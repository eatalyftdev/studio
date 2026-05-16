/**
 * Server-side only. Never import from client components or 'use client' files.
 * Uses the service role key which bypasses Row Level Security.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl         = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

let _adminClient: SupabaseClient | null = null;

export function getAdminClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseServiceRole) return null;
  if (_adminClient) return _adminClient;
  _adminClient = createClient(supabaseUrl, supabaseServiceRole, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  return _adminClient;
}

export const supabaseAdmin = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getAdminClient();
    if (!client) {
      if (prop === 'from') return () => ({ select: () => Promise.resolve({ data: [], error: null }), upsert: () => Promise.resolve({ error: null }), insert: () => Promise.resolve({ error: null }), delete: () => Promise.resolve({ error: null }), update: () => Promise.resolve({ error: null }) });
      if (prop === 'auth') return { admin: { createUser: () => Promise.resolve({ data: { user: null }, error: null }), deleteUser: () => Promise.resolve({ error: null }), generateLink: () => Promise.resolve({ data: null }) }, getUser: () => Promise.resolve({ data: { user: null }, error: null }) };
      return () => {};
    }
    const val = (client as any)[prop];
    return typeof val === 'function' ? val.bind(client) : val;
  },
});

export const isSupabaseAdminConfigured = Boolean(supabaseUrl && supabaseServiceRole);
