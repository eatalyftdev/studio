import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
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

export async function createServerSupabaseClient() {
  const cookieStore = await cookies()

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: COOKIE_OPTIONS,
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options as Parameters<typeof cookieStore.set>[2])
            )
          } catch {
            // Called from Server Component — middleware handles cookie refresh
          }
        },
      },
    }
  )
}

/** Convenience alias kept for backward compatibility */
export const createClient = createServerSupabaseClient

export async function getServerUser() {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    if (error || !user) return null
    return user
  } catch {
    return null
  }
}

export async function getServerProfile() {
  try {
    const user = await getServerUser()
    if (!user) return null

    const { getAdminClient } = await import('@/lib/supabase/admin')
    const admin = getAdminClient()
    if (!admin) return null

    const { data } = await admin
      .from('profiles')
      .select('id, email, role, status, must_change_password, display_name, photo_url')
      .eq('id', user.id)
      .single()

    return data ?? null
  } catch {
    return null
  }
}
