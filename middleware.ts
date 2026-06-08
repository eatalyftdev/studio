import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import {
  AUTH_PROTECTED_PREFIXES,
  ALL_LOGIN_PAGES,
  ROLE_DASHBOARD,
  ADMIN_ROLES,
  getLoginForPath,
} from '@/lib/auth/roles'

const isProd = process.env.NODE_ENV === 'production'

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // ── Skip static files and Next.js internals ───────────────────
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/auth/confirm') ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/manifest.json' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    /\.(.+)$/.test(pathname)
  ) {
    return NextResponse.next()
  }

  // ── Supabase env guard ────────────────────────────────────────
  const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL  || ''
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
  if (!supabaseUrl || !supabaseAnon) {
    return NextResponse.next()
  }

  // ── Build Supabase client (reads + refreshes session cookie) ──
  let response = NextResponse.next({ request })

  const supabase = createServerClient(supabaseUrl, supabaseAnon, {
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
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        )
      },
    },
  })

  // ── Read session — JWT validation only (no auth.sessions DB hit) ──
  // getSession() validates the JWT cryptographically without querying the
  // auth.sessions table. This prevents the "session_not_found 403" loop
  // that getUser() causes when sessions are not stored server-side.
  const { data: { session } } = await supabase.auth.getSession()

  const user       = session?.user ?? null
  const role       = (user?.app_metadata?.role as string | undefined) ?? null
  const isLoggedIn = !!user && !!session

  const isProtected = AUTH_PROTECTED_PREFIXES.some(p => pathname.startsWith(p))
  const isLoginPage = ALL_LOGIN_PAGES.some(p =>
    pathname === p || pathname.startsWith(p + '/')
  )

  // ── Not logged in + protected route → send to correct login ───
  if (!isLoggedIn && isProtected) {
    const loginDest = getLoginForPath(pathname)
    return NextResponse.redirect(new URL(loginDest, request.url))
  }

  // ── Logged in + on a login page → bounce to dashboard ─────────
  if (isLoggedIn && isLoginPage && role) {
    const dest = ROLE_DASHBOARD[role] ?? '/user/dashboard'
    return NextResponse.redirect(new URL(dest, request.url))
  }

  // ── Role mismatch guard ────────────────────────────────────────
  // e.g. a customer trying to access /admin/*
  if (isLoggedIn && role && pathname.startsWith('/admin')) {
    if (!ADMIN_ROLES.includes(role as any)) {
      return NextResponse.redirect(
        new URL(ROLE_DASHBOARD[role] ?? '/user/dashboard', request.url)
      )
    }
  }

  // ── Root → dashboard or login ──────────────────────────────────
  if (pathname === '/') {
    if (isLoggedIn && role) {
      return NextResponse.redirect(
        new URL(ROLE_DASHBOARD[role] ?? '/user/dashboard', request.url)
      )
    }
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // ── Pass through — return response with refreshed cookie ──────
  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|manifest\\.webmanifest|manifest\\.json|robots\\.txt|sitemap\\.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|json|webmanifest|txt|xml)$).*)',
  ],
}
