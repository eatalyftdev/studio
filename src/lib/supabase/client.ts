'use client'

import { createBrowserClient } from '@supabase/ssr'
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

let _client: ReturnType<typeof createBrowserClient<Database>> | null = null

export function createClient() {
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
  return _client
}

export const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)
