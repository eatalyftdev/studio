import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const isProd = process.env.NODE_ENV === 'production'

// ── Role → dashboard (all 14 portals) ────────────────────────────────────────
const ROLE_DASHBOARD: Record<string, string> = {
  superadmin:   '/admin/dashboard',
  admin:        '/admin/dashboard',
  accountant:   '/ledger/dashboard',
  dispatch:     '/dispatch/dashboard',
  agency_owner: '/agency/dashboard',
  sub_agent:    '/station/dashboard',
  influencer:   '/creator/dashboard',
  creator:      '/creator/dashboard',
  driver:       '/driver/dashboard',
  agent:        '/agent/dashboard',
  handyman:     '/handyman/dashboard',
  nanny:        '/nanny/dashboard',
  maid:         '/nanny/dashboard',
  hotel:        '/hotel/dashboard',
  vendor:       '/vendor/dashboard',
  customer:     '/user/dashboard',
}

// ── Protected prefixes — require a valid Supabase session ─────────────────────
const PROTECTED_PREFIXES = [
  '/admin', '/ledger', '/dispatch', '/agency', '/station',
  '/creator', '/driver', '/agent', '/handyman', '/nanny',
  '/hotel', '/vendor', '/user', '/dashboard',
]

// ── Auth-only paths — logged-in users are bounced to their dashboard ──────────
const AUTH_ONLY_PATHS = [
  '/auth/login', '/auth/signup', '/auth/reset-password',
  '/admin/login', '/driver/login', '/agent/login', '/vendor/login',
  '/hotel/login', '/handyman/login', '/nanny/login', '/agency/login',
  '/station/login', '/creator/login', '/ledger/login', '/dispatch/login',
  '/user/login', '/user/register', '/login', '/register',
]

// ── Always-public paths (marketing pages, no auth check) ─────────────────────
const PUBLIC_PREFIXES = [
  '/_next/', '/api/', '/static/', '/icons/', '/images/', '/og/',
  '/splash/', '/fonts/', '/sw.js', '/favicon', '/robots',
  '/sitemap', '/manifest',
]

const PUBLIC_EXACT = ['/', '/about', '/contact', '/faq', '/blog',
  '/food', '/bus', '/rides', '/parcels', '/terms', '/privacy', '/cookie',
  '/auth/pending', '/auth/callback', '/auth/confirm', '/auth/update-password',
  '/auth/bootstrap', '/admin/setup', '/admin/change-password',
]

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // 1. Skip static assets and internal Next.js routes
  if (PUBLIC_PREFIXES.some(p => pathname.startsWith(p)) || pathname.includes('.')) {
    return NextResponse.next()
  }

  // 2. Always-public routes — no auth check
  if (PUBLIC_EXACT.some(r => pathname === r || pathname.startsWith(r + '/'))) {
    return NextResponse.next()
  }

  // 3. Supabase env not configured — let page handle its own auth
  const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL  || ''
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
  if (!supabaseUrl || !supabaseAnon) {
    return NextResponse.next()
  }

  // 4. Build Supabase client that reads AND writes the session cookie
  //    IMPORTANT: Do NOT add any logic between here and getUser() —
  //    the cookie must be refreshed on every matched request.
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnon,
    {
      cookieOptions: {
        name:     'sb-mwrqparialiqdfgxiave-auth-token',
        domain:   isProd ? 'eatalyft.cm' : undefined,
        path:     '/',
        sameSite: 'lax' as const,
        secure:   isProd,
        maxAge:   60 * 60 * 24 * 7,
      },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // 5. Validate the session — getUser() verifies with auth server,
  //    getSession() only trusts the cookie without server check.
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  const isProtected = PROTECTED_PREFIXES.some(p => pathname.startsWith(p))
  const isAuthRoute = AUTH_ONLY_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'))

  // Helper: build redirect while preserving refreshed cookie
  function redirectTo(url: string, statusCode = 302): NextResponse {
    const res = NextResponse.redirect(new URL(url, request.url), statusCode)
    // Copy refreshed cookie so it survives the redirect
    supabaseResponse.cookies.getAll().forEach(({ name, value }) =>
      res.cookies.set(name, value)
    )
    return res
  }

  // 6. No session + protected route
  if (!user && isProtected) {
    if (authError) {
      // 403 / session_not_found = truly invalid token → redirect + clear stale cookie
      if (authError.status === 403 || authError.message?.includes('session')) {
        const dest = pathname.startsWith('/admin') ? '/admin/login' : '/auth/login'
        const loginUrl = new URL(dest, request.url)
        loginUrl.searchParams.set('next', pathname)
        const res = NextResponse.redirect(loginUrl)
        res.cookies.delete('sb-mwrqparialiqdfgxiave-auth-token')
        return res
      }
      // Network/timeout — let the page handle it rather than force a false logout
      return supabaseResponse
    }

    // No session at all (not an error, just unauthenticated)
    const dest = pathname.startsWith('/admin') ? '/admin/login' : '/auth/login'
    const loginUrl = new URL(dest, request.url)
    loginUrl.searchParams.set('next', pathname)
    return redirectTo(loginUrl.toString())
  }

  // 7. Has session + on an auth-only page → redirect to role dashboard
  if (user && isAuthRoute) {
    const role = (user.app_metadata?.role as string | undefined) ?? 'customer'
    return redirectTo(ROLE_DASHBOARD[role] ?? '/user/dashboard')
  }

  // 8. must_change_password gate
  if (user && isProtected) {
    const mustChangePw = user.app_metadata?.must_change_password === true
    if (mustChangePw && pathname !== '/admin/change-password') {
      return redirectTo('/admin/change-password')
    }

    const status = (user.app_metadata?.status as string | undefined) ?? 'active'
    if (status === 'suspended') {
      const res = redirectTo('/auth/login?error=suspended')
      res.cookies.delete('sb-mwrqparialiqdfgxiave-auth-token')
      return res
    }

    if (status === 'pending') {
      return redirectTo('/auth/pending')
    }
  }

  // 9. Pass through — MUST return supabaseResponse so the refreshed cookie
  //    is written back to the browser.
  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml|manifest\\.json|sw\\.js|icons|images|splash|og).*)',
  ],
}
