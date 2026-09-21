import { NextRequest, NextResponse } from 'next/server'
import {
  verifySession,
  SESSION_COOKIE,
} from '@/lib/session-jwt'
import {
  AUTH_PROTECTED_PREFIXES,
  ALL_LOGIN_PAGES,
  ROLE_DASHBOARD,
  getLoginForPath,
} from '@/lib/auth/roles'

// Edge-compatible — verifySession uses jose (Web Crypto), no Node.js APIs needed.

const AUTH_ENTRY_PATHS = [
  '/signup', '/user/signup', '/login', '/user/login',
  '/auth/signup', '/auth/login', '/verify',
];

function clientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    ''
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // ── Shared abuse-store block check, FIRST (edge-safe Upstash REST;
  //    no-op unless UPSTASH_* is configured — API routes enforce anyway) ──
  if (AUTH_ENTRY_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'))) {
    try {
      const { isIpBlockedEdge } = await import('@/lib/otp/edge')
      if (await isIpBlockedEdge(clientIp(request))) {
        return new NextResponse('Too many attempts. Try again later.', { status: 403 })
      }
    } catch {
      // fail open — API layer enforces authoritatively
    }
  }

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

  // ── Role-based Panel Access Control ──────────────────────────
  // Prevent any user from accessing another role's dashboard/panel
  const PANEL_ROLE_RULES: Array<{ prefix: string; allowedRoles: string[] }> = [
    { prefix: '/admin',      allowedRoles: ['superadmin', 'admin', 'super_admin'] },
    { prefix: '/vendor',     allowedRoles: ['vendor', 'shop', 'admin', 'superadmin'] },
    { prefix: '/driver',     allowedRoles: ['driver', 'admin', 'superadmin'] },
    { prefix: '/agent',      allowedRoles: ['agent', 'delivery_agent', 'admin', 'superadmin'] },
    { prefix: '/agency',     allowedRoles: ['agency_manager', 'agency_owner', 'agency', 'sub_agent', 'admin', 'superadmin'] },
    { prefix: '/station',    allowedRoles: ['sub_agent', 'agency_manager', 'agency', 'admin', 'superadmin'] },
    { prefix: '/dispatch',   allowedRoles: ['dispatch', 'admin', 'superadmin'] },
    { prefix: '/ledger',     allowedRoles: ['accountant', 'ledger', 'admin', 'superadmin'] },
    { prefix: '/hotel',      allowedRoles: ['hotel', 'hotel_manager', 'admin', 'superadmin'] },
    { prefix: '/handyman',   allowedRoles: ['handyman', 'admin', 'superadmin'] },
    { prefix: '/nanny',      allowedRoles: ['nanny', 'maid', 'cleaner', 'admin', 'superadmin'] },
    { prefix: '/creator',    allowedRoles: ['creator', 'influencer', 'admin', 'superadmin'] },
    { prefix: '/influencer', allowedRoles: ['influencer', 'creator', 'admin', 'superadmin'] },
    { prefix: '/shop',       allowedRoles: ['shop', 'vendor', 'admin', 'superadmin'] },
    { prefix: '/realtor',    allowedRoles: ['realtor', 'owner', 'admin', 'superadmin'] },
  ];

  if (isLoggedIn && role) {
    for (const rule of PANEL_ROLE_RULES) {
      if (pathname.startsWith(rule.prefix)) {
        if (!rule.allowedRoles.includes(role)) {
          return NextResponse.redirect(
            new URL(ROLE_DASHBOARD[role] ?? '/user/dashboard', request.url)
          );
        }
        break;
      }
    }
  }

  // ── must_change_password gate ─────────────────────────────────
  if (isLoggedIn && session?.mustChangePassword && pathname !== '/admin/change-password') {
    return NextResponse.redirect(
      new URL('/admin/change-password', request.url)
    )
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|manifest\\.webmanifest|manifest\\.json|robots\\.txt|sitemap\\.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest|txt|xml)$).*)',
  ],
}
