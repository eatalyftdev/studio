/**
 * @fileOverview EataLyft Horizon — Edge Middleware
 *
 * Runs on EVERY request before it hits any route handler.
 *
 * Guard order + redirect rule (shared with client guards via
 * src/lib/auth/panel-access.ts — ONE source of truth):
 *   1. passthrough path            → next (login pages, public landings, infra)
 *   2. unauthenticated + protected → that path's role login (?redirect=…)
 *   3. authenticated + wrong role  → /unauthorized (403) — NEVER a login page
 *   4. mustChangePassword flag     → /admin/change-password (except on it itself)
 *   5. otherwise                   → next + Cache-Control: no-store
 *
 * Role comes ONLY from the verified session JWT (jose/HS256) — no
 * firebase-admin, no Firestore/Supabase lookups on the Edge runtime.
 *
 * Dev-only step logs (devAuthLog): cookie present → verify ok → role →
 * decision, for the full /admin/login → session → middleware chain.
 */

import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession, isSessionConfigured } from '@/lib/session-jwt';
// Single policy module (routes, whitelist, decisions). The legacy
// src/lib/subdomains + src/lib/auth/panel-access modules re-export it.
import { evaluateAccess, CHANGE_PASSWORD_PATH } from '@/lib/route-policy';
import { devAuthLog } from '@/lib/auth/role-canonical';

const AUTH_ABUSE_PATHS = [
  '/signup', '/user/signup', '/login', '/user/login',
  '/auth/signup', '/auth/login', '/verify',
];

function clientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip') || '';
}
import { isPublicMarketingPath, isPublicTrackingPath, isProtectedPath, sanitizeNextParam, isRoleAuthEntryPath, getDashboardForRole } from '@/lib/route-policy';

/* ── Paths that always pass through unchanged ─────────────────────────────── */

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

/** Prefixes that bypass auth enforcement (login forms, public pages, infra). */
const PASSTHROUGH_PREFIXES = [
  '/api/',
  '/_next/',
  '/_vercel/',
  '/static/',
  '/icons/',
  '/fonts/',
  '/images/',
  // Public marketing pages (services hub & individual service pages)
  '/services',
  // Public tracking page (non-guessable IDs, rate-limited)
  '/track',
  // Customer / user auth (user and customer are the same role)
  '/user/login',
  '/user/signup',
  // Staff & operations (no self-signup; setup/signup are first-run public pages)
  '/admin/login',
  '/admin/setup',
  '/admin/signup',
  '/admin/dispatch/login',
  '/admin/dispatch/signup',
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
  '/realtor/login',
  '/forgot-password',
  '/verify',
  // Public discovery pages (tracking only - booking requires auth)
  '/track',
  // Public guest pages (product discovery, no session). Listed explicitly so
  // the public status survives even if someone re-adds them to the protected
  // prefixes above — passthrough runs before the protected check.
  '/gift-cards',
  '/esim',
];

/** File extensions that never need auth. */
const PASSTHROUGH_EXTS = /\.(png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|otf|css|js|map|txt|xml|json)$/i;

function isPassthrough(pathname: string): boolean {
  if (PASSTHROUGH_EXACT.has(pathname)) return true;
  if (PASSTHROUGH_EXTS.test(pathname)) return true;
  return PASSTHROUGH_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));
}

/* ── Core middleware ──────────────────────────────────────────────────────── */

const LEGACY_COOKIE_NAMES = [
  'supabase-auth-token',
  'sb-access-token',
  'sb-refresh-token',
  '__session',
];

/* ── Helpers ──────────────────────────────────────────────────────────────── */

function clearLegacyCookies(res: NextResponse): void {
  for (const name of LEGACY_COOKIE_NAMES) {
    res.cookies.set(name, '', { maxAge: 0, path: '/' });
  }
}

function finish(res: NextResponse, clearLegacy: boolean): NextResponse {
  if (clearLegacy) clearLegacyCookies(res);
  return res;
}

function redirectTo(request: NextRequest, target: string): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = target;
  url.search = '';
  return withNoCache(NextResponse.redirect(url));
}

function withNoCache(res: NextResponse): NextResponse {
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.headers.set('Pragma', 'no-cache');
  res.headers.set('Expires', '0');
  return res;
}

/* ── Core middleware ──────────────────────────────────────────────────────── */

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // Preserve the edge abuse block used by the former root middleware.
  if (AUTH_ABUSE_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    try {
      const { isIpBlockedEdge } = await import('@/lib/otp/edge');
      if (await isIpBlockedEdge(clientIp(request))) {
        return new NextResponse('Too many attempts. Try again later.', { status: 403 });
      }
    } catch {
      // API handlers remain authoritative if the optional edge store is unavailable.
    }
  }

  // ── One-time legacy cookie migration ─────────────────────────────────────
  // Users who logged in before the sb-…-auth-token cookie rename have stale
  // cookies that cause middleware to loop. Clear them now.
  const hasLegacyCookies = LEGACY_COOKIE_NAMES.some(n => request.cookies.has(n));

  /* 1. Public marketing pages — always allow (SEO, no auth) */
  if (isPublicMarketingPath(pathname)) {
    const res = NextResponse.next();
    if (hasLegacyCookies) clearLegacyCookies(res);
    return res;
  }

  /* 1b. Public tracking page — rate-limited, non-guessable IDs */
  if (isPublicTrackingPath(pathname)) {
    const res = NextResponse.next();
    if (hasLegacyCookies) clearLegacyCookies(res);
    return res;
  }

  /* 1b. /service/* → /services/* permanent redirect (308) */
  if (pathname.startsWith('/service/')) {
    const newPath = pathname.replace('/service/', '/services/');
    const url = request.nextUrl.clone();
    url.pathname = newPath;
    const res = NextResponse.redirect(url, 308);
    if (hasLegacyCookies) clearLegacyCookies(res);
    return res;
  }

  /* Role login/signup pages are public for guests, but not for signed-in users. */
  if (isRoleAuthEntryPath(pathname)) {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    const session = await verifySession(token);
    if (session) {
      const destination = session.mustChangePassword
        ? CHANGE_PASSWORD_PATH
        : getDashboardForRole(session.role);
      return finish(redirectTo(request, destination), hasLegacyCookies);
    }
    const response = withNoCache(NextResponse.next());
    if (token) response.cookies.set(SESSION_COOKIE, '', { maxAge: 0, path: '/' });
    return finish(response, hasLegacyCookies);
  }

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

  /* 3. Read + verify the __eatalyft_session cookie (jose HS256 — edge-safe) */
  const cookieValue = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(cookieValue);
  devAuthLog('middleware.verify', {
    path: pathname,
    cookiePresent: !!cookieValue,
    verifyOk: !!session,
    role: session?.role ?? null,
    mustChangePassword: session?.mustChangePassword === true,
  });

  /* 4. Protected path enforcement */
  if (!isProtectedPath(pathname)) {
    const res = NextResponse.next();
    if (hasLegacyCookies) clearLegacyCookies(res);
    return res;
  }

  /* 5. ONE guard decision — shared with every client guard (panel-access) */
  const decision = evaluateAccess({ pathname, session });

  // Prefetch/RSC requests must never navigate the user. A logged-out prefetch
  // of a protected route gets a bare 401 (no Location, no login HTML) so the
  // router discards it instead of caching a login page under a protected URL
  // or logging "Failed to fetch RSC payload". Real navigations fall through
  // to the login redirect below, unchanged.
  const isPrefetch =
    request.headers.get('Next-Router-Prefetch') === '1' ||
    request.headers.get('RSC') === '1';
  if (isPrefetch && decision.type === 'login') {
    devAuthLog('middleware.prefetch-denied', { path: pathname });
    return new NextResponse(null, {
      status: 401,
      headers: { 'x-robots-tag': 'noindex', 'Cache-Control': 'no-store' },
    });
  }

  switch (decision.type) {
    case 'public':
      devAuthLog('middleware.decision', { path: pathname, decision: 'public' });
      return finish(NextResponse.next(), hasLegacyCookies);

    case 'login': {
      // Unauthenticated → this path's role login page, preserving the target.
      // An explicit, valid ?redirect= already on the URL (e.g. a service page
      // CTA pointing at its app route) wins over the app path itself, so the
      // user returns where they came from instead of a generic landing.
      devAuthLog('middleware.decision', {
        path: pathname,
        decision: 'login',
        loginPath: decision.loginPath,
      });
      const url = request.nextUrl.clone();
      const keep = sanitizeNextParam(url.searchParams.get('redirect'));
      url.pathname = decision.loginPath;
      url.search = '';
      url.searchParams.set('redirect', keep ?? decision.redirectTo ?? pathname);
      const res = NextResponse.redirect(url);
      /* Stale/invalid cookie caused this — clear it so the loop can't repeat */
      if (cookieValue && !session) {
        res.cookies.set(SESSION_COOKIE, '', { maxAge: 0, path: '/' });
      }
      return finish(res, hasLegacyCookies);
    }

    case 'change-password':
      devAuthLog('middleware.decision', { path: pathname, decision: 'change-password' });
      return finish(redirectTo(request, CHANGE_PASSWORD_PATH), hasLegacyCookies);

    case 'forbidden': {
      // Authenticated but wrong role → 403 page. The session cookie STAYS —
      // the user is still signed in, just not for this panel.
      devAuthLog('middleware.decision', {
        path: pathname,
        decision: 'forbidden',
        role: session?.role ?? null,
      });
      return finish(redirectTo(request, '/unauthorized'), hasLegacyCookies);
    }

    case 'redirect': {
      // Authenticated but wrong role on a prefix with a friendlier destination
      // (e.g. a customer on /hotel/* → /hotels). Single hop by construction:
      // the target is never a protected prefix that maps back here.
      devAuthLog('middleware.decision', {
        path: pathname,
        decision: 'redirect',
        to: decision.to,
      });
      return finish(redirectTo(request, decision.to), hasLegacyCookies);
    }

    case 'allow':
    default:
      devAuthLog('middleware.decision', { path: pathname, decision: 'allow', role: session?.role });
      return finish(withNoCache(NextResponse.next()), hasLegacyCookies);
  }
}

/* ── Matcher ── */

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|manifest\\.webmanifest|manifest\\.json|robots\\.txt|sitemap\\.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webp|woff|woff2|ttf|otf|css|js|map)$).*)',
  ],
};
