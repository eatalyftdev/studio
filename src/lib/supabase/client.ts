import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/types/database.types'

const isProd = process.env.NODE_ENV === 'production'

let _client: ReturnType<typeof createBrowserClient<Database>> | null = null

export function createClient() {
  if (_client) return _client

  _client = createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: {
        name:     'sb-mwrqparialiqdfgxiave-auth-token',
        domain:   isProd ? 'eatalyft.cm' : undefined,
        path:     '/',
        sameSite: 'lax',
        secure:   isProd,
        maxAge:   60 * 60 * 24 * 7,
      },
      auth: {
        flowType:           'pkce',
        autoRefreshToken:   true,
        persistSession:     true,
        detectSessionInUrl: true,
        storageKey:         'sb-mwrqparialiqdfgxiave-auth-token',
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
 * All existing code that does `import { supabase } from '@/lib/supabase/client'`
 * continues to work unchanged. The proxy defers createClient() until first
 * property access so it is safe in SSR/edge contexts.
 */
export const supabase = new Proxy({} as ReturnType<typeof createClient>, {
  get(_target, prop, receiver) {
    return Reflect.get(createClient(), prop, receiver)
  },
  set(_target, prop, value) {
    return Reflect.set(createClient(), prop, value)
  },
})
