/**
 * EataLyft — Browser-side Supabase client (singleton)
 *
 * Uses NEXT_PUBLIC_ vars so it is safe to import in client components.
 * For server-side / Edge Function use, create a separate client with
 * SUPABASE_SERVICE_ROLE_KEY.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL  = process.env.NEXT_PUBLIC_SUPABASE_URL  || '';
const SUPABASE_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

let _client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_ANON) return null;
  if (!_client) {
    _client = createClient(SUPABASE_URL, SUPABASE_ANON, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  }
  return _client;
}

/** True when Supabase env vars are configured */
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON);
