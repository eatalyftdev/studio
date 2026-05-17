/**
 * Shared Supabase admin client for all scripts.
 * Applies the ws transport fix required for Node.js < 22.
 *
 * Usage in any script:
 *   import { getSupabaseAdmin } from './supabase-client'
 *   const sb = getSupabaseAdmin()
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import ws from 'ws';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

let _client: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (_client) return _client;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      'Missing env vars: NEXT_PUBLIC_SUPABASE_URL and/or SUPABASE_SERVICE_ROLE_KEY\n' +
      'Make sure .env.local exists and contains both values.'
    );
  }

  _client = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    realtime: {
      transport: ws as unknown as typeof WebSocket,
    },
  });

  return _client;
}
