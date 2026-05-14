import { NextResponse, type NextRequest } from 'next/server';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { ROLE_REGISTRY } from '@/config/roles';

/**
 * Eatalyft — Unified Routing Middleware
 * 
 * Consolidates all role-based traffic through the apex domain.
 * Enforces role-guards based on URL path segments.
 */

const VALID_ROLES = Object.keys(ROLE_REGISTRY);
const PUBLIC_PATHS = ['/login', '/register', '/forgot-password'];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const segments = pathname.split('/').filter(Boolean);
  const urlRole = segments[0];
  const subPath = '/' + segments.slice(1).join('/');

  // 1. Skip for static assets and internal APIs
  if (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/static/') ||
    pathname.startsWith('/api/auth') ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt'
  ) {
    return NextResponse.next();
  }

  // 2a. Catch bare /dashboard (no role prefix) — redirect to role dashboard or user login
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    const { SESSION_COOKIE, verifySession } = await import('@/lib/session-jwt');
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    const user = token ? await verifySession(token) : null;
    if (user?.role) {
      const { ROLE_DASHBOARD_MAP } = await import('@/lib/role-routes');
      const dest = ROLE_DASHBOARD_MAP[user.role] ?? '/user/dashboard';
      return NextResponse.redirect(new URL(dest, req.url));
    }
    return NextResponse.redirect(new URL('/user/login', req.url));
  }

  // 2. Handle 301 redirects for legacy subdomains (if host is detected)
  const host = req.headers.get('host') || '';
  const apexDomain = process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm';
  if (host.includes('.') && !host.startsWith('www.') && host.endsWith(apexDomain)) {
    const subdomain = host.split('.')[0];
    if (VALID_ROLES.includes(subdomain)) {
      return NextResponse.redirect(new URL(`https://${apexDomain}/${subdomain}${pathname}`, req.url), 301);
    }
  }

  // 3. Role-Guard Logic
  if (VALID_ROLES.includes(urlRole)) {
    // If it's a public path within the role (e.g. /vendor/login), allow through
    if (PUBLIC_PATHS.includes(subPath) || subPath === '/') {
        return NextResponse.next();
    }

    // Check auth for protected role routes
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    const user = token ? await verifySession(token) : null;

    if (!user) {
      // Not authenticated -> redirect to role's login
      const loginUrl = new URL(`/${urlRole}/login`, req.url);
      if (subPath !== '/login') {
        loginUrl.searchParams.set('next', pathname);
      }
      return NextResponse.redirect(loginUrl);
    }

    if (user.role !== urlRole) {
      // Authenticated but wrong role -> redirect to their actual dashboard
      return NextResponse.redirect(new URL(`/${user.role}/dashboard`, req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml).*)',
  ],
};
