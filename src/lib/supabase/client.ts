/**
 * Supabase browser client — DATA ONLY.
 * Auth is handled by Firebase. This client never manages sessions.
 *
 * All existing code that does:
 *   import { supabase } from '@/lib/supabase/client'
 *   import { createClient } from '@/lib/supabase/client'
 * continues to work unchanged — only the underlying auth config changes.
 */
import { createClient as _createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database.types'

export const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)

let _client: ReturnType<typeof _createClient<Database>> | null = null

export function createClient() {
  if (_client) return _client
  if (!isSupabaseConfigured) {
    throw new Error(
      '[Supabase] NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are not set. ' +
      'Supabase data features are unavailable.'
    )
  }
  _client = _createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        autoRefreshToken:   false,
        persistSession:     false,
        detectSessionInUrl: false,
      },
    }
  )
  return _client
}

/** No-op Supabase client returned when env vars are not configured. */
function makeNoopClient() {
  const noopQuery = () => ({
    select: () => noopQuery(),
    insert: () => noopQuery(),
    update: () => noopQuery(),
    upsert: () => noopQuery(),
    delete: () => noopQuery(),
    eq: () => noopQuery(),
    neq: () => noopQuery(),
    in: () => noopQuery(),
    single: () => Promise.resolve({ data: null, error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then: (resolve: (v: any) => any) => Promise.resolve({ data: null, error: null }).then(resolve),
  })

  return {
    from: () => noopQuery(),
    channel: (_name: string) => ({
      on: () => ({ subscribe: () => ({}) }),
      subscribe: () => ({}),
    }),
    removeChannel: () => Promise.resolve(),
    rpc: () => Promise.resolve({ data: null, error: null }),
    storage: { from: () => ({ upload: () => Promise.resolve({ data: null, error: null }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
  } as any
}

/**
 * Backward-compatible singleton.
 * All existing `import { supabase } from '@/lib/supabase/client'` calls work.
 * Note: supabase.auth.* methods are not used for session management.
 * When Supabase env vars are not set, all calls silently return empty data
 * so the app degrades gracefully instead of crashing.
 */
export const supabase = new Proxy({} as ReturnType<typeof createClient>, {
  get(_target, prop, receiver) {
    if (!isSupabaseConfigured) {
      return Reflect.get(makeNoopClient(), prop, receiver)
    }
    return Reflect.get(createClient(), prop, receiver)
  },
  set(_target, prop, value) {
    if (!isSupabaseConfigured) return true
    return Reflect.set(createClient(), prop, value)
  },
})
