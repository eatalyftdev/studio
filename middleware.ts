import { NextRequest, NextResponse } from 'next/server'
import {
  verifySession,
  SESSION_COOKIE,
} from '@/lib/session-jwt'
import {
  AUTH_PROTECTED_PREFIXES,
  ALL_LOGIN_PAGES,
  ROLE_DASHBOARD,
  ADMIN_ROLES,
  getLoginForPath,
} from '@/lib/auth/roles'

// Edge-compatible — verifySession uses jose (Web Crypto), no Node.js APIs needed.

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // ── Always pass through ───────────────────────────────────────
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/auth/confirm') ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/manifest.json'        ||
    pathname === '/robots.txt'           ||
    pathname === '/sitemap.xml'          ||
    /\.(.+)$/.test(pathname)
  ) {
    return NextResponse.next()
  }

  // ── Read + verify session cookie (HS256 JWT via jose — edge-safe) ─
  const token   = request.cookies.get(SESSION_COOKIE)?.value
  const session = await verifySession(token)

  const role      = session?.role ?? null
  const uid       = session?.uid  ?? null
  const isLoggedIn = !!uid && !!role

  const isProtected = AUTH_PROTECTED_PREFIXES.some(p => pathname.startsWith(p))
  const isLoginPage = ALL_LOGIN_PAGES.some(p =>
    pathname === p || pathname.startsWith(p + '/')
  )

  // ── Invalid / expired cookie on a protected route ─────────────
  // Clear the stale cookie and send to the correct login page.
  if (token && !session && isProtected) {
    const response = NextResponse.redirect(
      new URL(getLoginForPath(pathname), request.url)
    )
    response.cookies.delete(SESSION_COOKIE)
    return response
  }

  // ── Not logged in + protected route ───────────────────────────
  if (!isLoggedIn && isProtected) {
    return NextResponse.redirect(
      new URL(getLoginForPath(pathname), request.url)
    )
  }

  // ── Logged in + on a login page → bounce to dashboard ─────────
  if (isLoggedIn && isLoginPage) {
    return NextResponse.redirect(
      new URL(ROLE_DASHBOARD[role!] ?? '/user/dashboard', request.url)
    )
  }

  // ── Role mismatch: customer / driver / etc. trying /admin/* ───
  if (isLoggedIn && role && pathname.startsWith('/admin')) {
    if (!ADMIN_ROLES.includes(role as any)) {
      return NextResponse.redirect(
        new URL(ROLE_DASHBOARD[role] ?? '/user/dashboard', request.url)
      )
    }
  }

  // ── must_change_password gate ─────────────────────────────────
  if (isLoggedIn && session?.mustChangePassword && pathname !== '/admin/change-password') {
    return NextResponse.redirect(
      new URL('/admin/change-password', request.url)
    )
  }

  // ── Root → dashboard or login ──────────────────────────────────
  if (pathname === '/') {
    return NextResponse.redirect(
      new URL(
        isLoggedIn && role ? (ROLE_DASHBOARD[role] ?? '/user/dashboard') : '/login',
        request.url
      )
    )
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|manifest\\.webmanifest|manifest\\.json|robots\\.txt|sitemap\\.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest|txt|xml)$).*)',
  ],
}
