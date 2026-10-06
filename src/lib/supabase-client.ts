'use client';

/**
 * EataLyft — Browser-side Supabase client (singleton).
 * Uses NEXT_PUBLIC_ vars — safe to import in client components.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  createRealtimeGuard,
  publishRealtimeState,
  type RealtimeGuard,
} from '@/lib/supabase-realtime-guard';

const SUPABASE_URL  = process.env.NEXT_PUBLIC_SUPABASE_URL      || '';
const SUPABASE_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

let _client: SupabaseClient | null = null;
let _guard: RealtimeGuard | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_ANON) return null;
  if (!_client) {
    const guard = createRealtimeGuard({
      onStatusChange: () => publishRealtimeState(guard.getState()),
      onGiveUp: () => {
        // Returning a large delay from reconnectAfterMs only defers the next
        // attempt — disconnecting is what actually stops the retry loop.
        publishRealtimeState(guard.getState());
        void _client?.realtime
          .disconnect(1000, 'realtime-guard: unreachable, giving up')
          .catch(() => {});
      },
    });
    _guard = guard;

    _client = createClient(SUPABASE_URL, SUPABASE_ANON, {
      auth: { persistSession: true, autoRefreshToken: true },
      realtime: {
        reconnectAfterMs: guard.reconnectAfterMs,
        // A heartbeat that comes back 'ok' proves the socket is alive, so the
        // give-up budget restarts instead of carrying over old blips.
        heartbeatCallback: (status) => {
          if (status === 'ok') guard.markConnected();
        },
      },
    });
    publishRealtimeState(guard.getState());
  }
  return _client;
}

/** Null until the client is first created — used by status UI. */
export function getRealtimeGuard(): RealtimeGuard | null {
  return _guard;
}

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON);
