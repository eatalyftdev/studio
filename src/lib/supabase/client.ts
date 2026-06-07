import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database.types'

const isProd = process.env.NODE_ENV === 'production'

const COOKIE_OPTIONS = {
  name: 'sb-mwrqparialiqdfgxiave-auth-token',
  domain: isProd ? 'eatalyft.cm' : undefined,
  path: '/' as const,
  sameSite: 'lax' as const,
  secure: isProd,
  maxAge: 60 * 60 * 24 * 7,
}

let _client: SupabaseClient<Database> | null = null

export function createClient(): SupabaseClient<Database> {
  if (!_client) {
    _client = createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookieOptions: COOKIE_OPTIONS,
        auth: {
          flowType: 'pkce',
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
          storageKey: 'eatalyft_auth_session',
        },
        global: {
          headers: {
            'x-app-version': process.env.NEXT_PUBLIC_APP_VERSION ?? '1.0.0',
          },
        },
      }
    )
  }
  return _client!
}

export const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)

/**
 * Backward-compatible singleton.
 * All existing code that does `import { supabase } from '@/lib/supabase/client'`
 * continues to work unchanged. The proxy defers createClient() until first
 * property access so it is safe in SSR/edge contexts (no window at module load).
 */
export const supabase = new Proxy({} as ReturnType<typeof createClient>, {
  get(_target, prop, receiver) {
    return Reflect.get(createClient(), prop, receiver)
  },
  set(_target, prop, value) {
    return Reflect.set(createClient(), prop, value)
  },
})
