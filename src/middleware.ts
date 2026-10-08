/**
 * @fileOverview EataLyft Horizon — Edge Middleware
 *
 * Runs on EVERY request before it hits any route handler.
 *
 * Responsibilities:
 *  1. Subdomain → internal panel rewrite  (production: admin.eatalyft.cm → /admin)
 *  2. Protected-path enforcement          (verify __eatalyft_session cookie)
 *  3. Session-expiry redirect             (expired cookie → /session-expired)
 *  4. Unauthenticated redirect            (missing cookie → role login page)
 *  5. Cache-Control: no-store             (all protected paths, prevents back-button leaks)
 *
 * Edge-runtime safe — only imports from jose (via session-jwt) and next/server.
 */

import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession, isSessionConfigured } from '@/lib/session-jwt';
import {
  isProtectedPath,
} from '@/lib/subdomains';
import { getLoginPathForRoute } from '@/lib/role-routes';

/* ── Paths that always pass through unchanged ──────────────────────────────── */

/**
 * Exact paths that bypass all auth enforcement.
 * (login pages, public landings, PWA entry, UX pages)
 */
const PASSTHROUGH_EXACT = new Set([
  '/',
  '/app-entry',
  '/unauthorized',
  '/session-expired',
  '/forgot-password',
  '/verify-email',
  '/verify',
  '/privacy',
  '/terms',
  '/contact',
  '/faq',
  '/cookie-policy',
]);

/** Path users with must_change_password=true are redirected to (and allowed through). */
const CHANGE_PASSWORD_PATH = '/admin/change-password';

/** Map role → allowed path prefix. User can only access paths under their role's prefix. */
function rolePrefixForRole(role: string): string | null {
  if (!role) return null;
  // Admin family
  if (role === 'admin' || role === 'superadmin' || role === 'super_admin' || role === 'superAdmin' || role === 'accountant' || role === 'support') {
    return '/admin';
  }
  // Role-specific prefixes
  const prefixMap: Record<string, string> = {
    driver: '/driver',
    agent: '/agent',
    vendor: '/vendor',
    dispatch: '/dispatch',
    agency: '/agency',
    hotel: '/hotel',
    handyman: '/handyman',
    nanny: '/nanny',
    station: '/station',
    ledger: '/ledger',
    creator: '/creator',
    staff: '/staff',
    store: '/store',
    shop: '/shop',
    realtor: '/realtor',
    sub_agent: '/station',
  };
  return prefixMap[role] || null;
}

/** Prefixes that bypass auth enforcement (login forms, public pages, infra). */
const PASSTHROUGH_PREFIXES = [
  '/api/',
  '/_next/',
  '/_vercel/',
  '/static/',
  '/icons/',
  '/fonts/',
  '/images/',
  // Customer / user auth (user and customer are the same role)
  '/user/login',
  '/user/signup',
  // Staff & operations (no self-signup)
  '/admin/login',
  '/staff/login',
  '/dispatch/login',
  '/ledger/login',
  '/station/login',
  '/station/signup',
  // Partner roles with self-signup
  '/driver/login',
  '/driver/signup',
  '/agent/login',
  '/agent/signup',
  '/vendor/login',
  '/vendor/signup',
  '/agency/login',
  '/agency/signup',
  '/creator/login',
  '/creator/signup',
  '/hotel/login',
  '/hotel/signup',
  '/handyman/login',
  '/handyman/signup',
  '/nanny/login',
  '/nanny/signup',
  '/store/login',
  '/store/signup',
  '/shop/login',
  '/shop/signup',
  '/shop',
  '/influencer/login',
  '/forgot-password',
  '/verify',
  // Public discovery pages (booking itself requires auth)
  '/bus',
  '/trips',
];

/** File extensions that never need auth. */
const PASSTHROUGH_EXTS = /\.(png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|otf|css|js|map|txt|xml|json)$/i;

function isPassthrough(pathname: string): boolean {
  if (PASSTHROUGH_EXACT.has(pathname)) return true;
  if (PASSTHROUGH_EXTS.test(pathname)) return true;
  return PASSTHROUGH_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));
}

/* ── Core middleware ───────────────────────────────────────────────────────── */

const LEGACY_COOKIE_NAMES = [
  'supabase-auth-token',
  'sb-access-token',
  'sb-refresh-token',
  '__session',
];

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;

  // ── One-time legacy cookie migration ──────────────────────────────────────
  // Users who logged in before the sb-mwrqparialiqdfgxiave-auth-token cookie
  // rename have stale cookies that cause middleware to loop. Clear them now.
  const hasLegacyCookies = LEGACY_COOKIE_NAMES.some(n => request.cookies.has(n));


  /* 1. Always pass through non-rewritable infra paths early */
  if (isPassthrough(pathname)) {
    const res = NextResponse.next();
    if (hasLegacyCookies) clearLegacyCookies(res);
    return res;
  }

  /* 2. If session system is not configured, let the app handle auth itself */
  if (!isSessionConfigured()) {
    const res = NextResponse.next();
    if (hasLegacyCookies) clearLegacyCookies(res);
    return res;
  }

  /* 3. Protected path enforcement */
  if (!isProtectedPath(pathname)) {
    const res = NextResponse.next();
    if (hasLegacyCookies) clearLegacyCookies(res);
    return res;
  }

  const cookieValue = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(cookieValue);

  if (session) {
    // Gate: if the session JWT carries mustChangePassword === true, only
    // allow the change-password path through — redirect everything else.
    // Treat null/undefined as false — a missing flag is not a lock.
    if (session.mustChangePassword === true && pathname !== CHANGE_PASSWORD_PATH) {
      const url = request.nextUrl.clone();
      url.pathname = CHANGE_PASSWORD_PATH;
      url.search = '';
      const res = NextResponse.redirect(url);
      addNoCacheHeaders(res);
      if (hasLegacyCookies) clearLegacyCookies(res);
      return res;
    }

    // Role-based path access control: verify session.role matches pathname prefix
    // Prevents a user with role 'customer' from accessing /admin/*, etc.
    const rolePrefix = rolePrefixForRole(session.role);
    if (rolePrefix && !pathname.startsWith(rolePrefix)) {
      // Role doesn't match path — redirect to the correct login for their role
      const loginPath = getLoginPathForRoute(session.role);
      const url = request.nextUrl.clone();
      url.pathname = loginPath;
      url.search = '';
      const res = NextResponse.redirect(url);
      addNoCacheHeaders(res);
      if (hasLegacyCookies) clearLegacyCookies(res);
      return res;
    }

    const res = NextResponse.next();
    addNoCacheHeaders(res);
    if (hasLegacyCookies) clearLegacyCookies(res);
    return res;
  }

  /* 5. No valid session on a protected path */
  const cookieExists = !!cookieValue;

  if (cookieExists) {
    /*
     * Cookie present but invalid/expired → redirect directly to login.
     * Preserve the intended destination in ?redirect= so the login page
     * can bounce the user back after successful auth.
     */
    const loginPath = getLoginPathForRoute(pathname);
    const url = request.nextUrl.clone();
    url.pathname = loginPath;
    url.search = '';
    // Only preserve redirect for non-root protected paths
    if (pathname !== '/' && !pathname.startsWith('/admin/change-password')) {
      url.searchParams.set('redirect', pathname);
    }
    const res = NextResponse.redirect(url);
    /* Clear the stale session cookie so the redirect loop can't repeat */
    res.cookies.set(SESSION_COOKIE, '', { maxAge: 0, path: '/' });
    if (hasLegacyCookies) clearLegacyCookies(res);
    return res;
  }

  /* Cookie fully absent → straight to login, preserving intended destination */
  const loginPath = getLoginPathForRoute(pathname);
  const url = request.nextUrl.clone();
  url.pathname = loginPath;
  url.search = '';
  if (pathname !== '/' && !pathname.startsWith('/admin/change-password')) {
    url.searchParams.set('redirect', pathname);
  }
  const loginRes = NextResponse.redirect(url);
  if (hasLegacyCookies) clearLegacyCookies(loginRes);
  return loginRes;
}

/* ── Helpers ───────────────────────────────────────────────────────────────── */

function clearLegacyCookies(res: NextResponse): void {
  for (const name of LEGACY_COOKIE_NAMES) {
    res.cookies.set(name, '', { maxAge: 0, path: '/' });
  }
}

function addNoCacheHeaders(res: NextResponse): void {
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.headers.set('Pragma', 'no-cache');
  res.headers.set('Expires', '0');
}

/* ── Matcher ───────────────────────────────────────────────────────────────── */

export const config = {
  matcher: [
    /*
     * Match every path EXCEPT:
     *   - /_next/static  (static chunk files)
     *   - /_next/image   (image optimization)
     *   - /favicon.ico
     *   - Files with a known static extension at the root level
     */
    '/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|otf|css|js|map)$).*)',
  ],
};
