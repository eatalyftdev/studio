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

let _client: ReturnType<typeof _createClient<Database>> | null = null

export function createClient() {
  if (_client) return _client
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

export const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)

/**
 * Backward-compatible singleton.
 * All existing `import { supabase } from '@/lib/supabase/client'` calls work.
 * Note: supabase.auth.* methods are not used for session management.
 */
export const supabase = new Proxy({} as ReturnType<typeof createClient>, {
  get(_target, prop, receiver) {
    return Reflect.get(createClient(), prop, receiver)
  },
  set(_target, prop, value) {
    return Reflect.set(createClient(), prop, value)
  },
})
