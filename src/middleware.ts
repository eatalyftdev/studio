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
  getSubdomain,
  getDevSubdomain,
  rewriteForSubdomain,
  isRewritablePath,
  isProtectedPath,
  SUBDOMAIN_MAP,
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
  '/login',
  '/signup',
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
  '/creators',  // public landing (not /creators/dashboard etc.)
]);

/** Prefixes that bypass auth enforcement (login forms, public pages, infra). */
const PASSTHROUGH_PREFIXES = [
  '/api/',
  '/_next/',
  '/_vercel/',
  '/static/',
  '/icons/',
  '/fonts/',
  '/images/',
  // Role-specific login pages
  '/login/',          // /login/dispatch, /login/hotel, /login/handyman, /login/nanny
  '/driver/login',
  '/agent/login',
  '/admin/login',
  '/vendor/login',
  '/vendor/signup',
  '/signup/',
  '/creators/login',
  '/signup/agency',   // /signup/agency/login
  '/forgot-password',
  '/verify',
];

/** File extensions that never need auth. */
const PASSTHROUGH_EXTS = /\.(png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|otf|css|js|map|txt|xml|json)$/i;

function isPassthrough(pathname: string): boolean {
  if (PASSTHROUGH_EXACT.has(pathname)) return true;
  if (PASSTHROUGH_EXTS.test(pathname)) return true;
  return PASSTHROUGH_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));
}

/* ── Core middleware ───────────────────────────────────────────────────────── */

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const host = request.headers.get('host');

  /* 1. Always pass through non-rewritable infra paths early */
  if (isPassthrough(pathname)) {
    return NextResponse.next();
  }

  /* 2. Subdomain rewriting (production: admin.eatalyft.cm → /admin/...) */
  const simParam = request.nextUrl.searchParams.get('_subdomain');
  const subdomain = getSubdomain(host) ?? getDevSubdomain(host, simParam);

  if (subdomain && isRewritablePath(pathname)) {
    const rewritePath = rewriteForSubdomain(subdomain, pathname);
    if (rewritePath) {
      const url = request.nextUrl.clone();
      url.pathname = rewritePath;
      const res = NextResponse.rewrite(url);
      addNoCacheHeaders(res);
      return res;
    }
  }

  /* 3. If session system is not configured, let the app handle auth itself */
  if (!isSessionConfigured()) {
    return NextResponse.next();
  }

  /* 4. Protected path enforcement */
  if (!isProtectedPath(pathname)) {
    return NextResponse.next();
  }

  const cookieValue = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(cookieValue);

  if (session) {
    /* Valid session — check subdomain role access (production only) */
    if (subdomain) {
      const cfg = SUBDOMAIN_MAP[subdomain];
      if (cfg && !cfg.roles.includes(session.role)) {
        return NextResponse.redirect(new URL('/unauthorized', request.url));
      }
    }

    const res = NextResponse.next();
    addNoCacheHeaders(res);
    return res;
  }

  /* 5. No valid session on a protected path */
  const cookieExists = !!cookieValue;
  const next = encodeURIComponent(pathname + search);

  if (cookieExists) {
    /*
     * Cookie present but invalid/expired → show session-expired UX.
     * The page auto-redirects to the correct login after 2 s.
     */
    const loginPath = getLoginPathForRoute(pathname);
    const url = request.nextUrl.clone();
    url.pathname = '/session-expired';
    url.search = `?next=${next}&login=${encodeURIComponent(loginPath)}`;
    const res = NextResponse.redirect(url);
    /* Clear the stale cookie so the redirect loop can't repeat */
    res.cookies.set(SESSION_COOKIE, '', { maxAge: 0, path: '/' });
    return res;
  }

  /* Cookie fully absent → straight to login */
  const loginPath = getLoginPathForRoute(pathname);
  const url = request.nextUrl.clone();
  url.pathname = loginPath;
  url.search = `?next=${next}`;
  return NextResponse.redirect(url);
}

/* ── Helpers ───────────────────────────────────────────────────────────────── */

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
