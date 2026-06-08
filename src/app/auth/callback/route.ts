import { createServerSupabaseClient } from '@/lib/supabase/server'
import { NextResponse, type NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code  = searchParams.get('code')
  const next  = searchParams.get('next') ?? '/dashboard'
  const error = searchParams.get('error')

  // Surface Supabase OAuth errors clearly
  if (error) {
    return NextResponse.redirect(`${origin}/auth/login?error=${encodeURIComponent(error)}`)
  }

  if (code) {
    const supabase = await createServerSupabaseClient()
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)

    if (!exchangeError) {
      // Fix 4: validate ?next= to prevent open-redirect loops
      const safeNext =
        next.startsWith('/') &&
        !next.startsWith('/auth') &&
        !next.includes('/login') &&
        !next.includes('/signup')
          ? next
          : '/dashboard'

      return NextResponse.redirect(`${origin}${safeNext}`)
    }

    console.error('[auth/callback] exchangeCodeForSession error:', exchangeError.message)
  }

  return NextResponse.redirect(`${origin}/auth/login?error=callback_failed`)
}
