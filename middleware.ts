/**
 * @fileOverview EataLyft Horizon — Next.js Edge Middleware
 *
 * Responsibilities (in order):
 *   1. Subdomain detection + URL rewrite to internal panel routes
 *      (admin.eatalyft.cm/dashboard → /admin/dashboard)
 *   2. Role-based access control via signed session cookie (HS256 JWT)
 *      verified at the edge with `jose`. Unauth → apex /login. Wrong role →
 *      apex /unauthorized.
 *   3. Legacy apex → subdomain 301 redirects
 *      (eatalyft.cm/admin/dashboard → admin.eatalyft.cm/dashboard)
 *   4. CORS preflight handling on /api/*
 *   5. Strict security headers on every response
 *   6. Cache-Control: no-store on authenticated pages (prevents bfcache leaks)
 *   7. HTTP → HTTPS upgrade in production
 *
 * Graceful degradation: when SESSION_JWT_SECRET is not configured, role
 * enforcement is skipped (warn-and-allow) so the app keeps working until the
 * secret is added. Rewrites and redirects continue to function.
 *
 * Runs on Vercel's edge runtime — no Node.js APIs.
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  APEX_DOMAIN,
  getSubdomain,
  getDevSubdomain,
  rewriteForSubdomain,
  legacyApexRedirect,
  isProtectedPath,
  buildSubdomainUrl,
  isRoleAllowed,
  getLoginPathForSubdomain,
  APEX_ONLY_PATHS,
  SUBDOMAIN_MAP,
} from './src/lib/subdomains';
import { verifySession, SESSION_COOKIE, isSessionConfigured } from './src/lib/session-jwt';

/* ── CORS allow-list ───────────────────────────────────────────────────── */

const ALLOWED_ORIGINS = new Set([
  `https://${APEX_DOMAIN}`,
  `https://www.${APEX_DOMAIN}`,
  `https://dev.${APEX_DOMAIN}`,
  // Subdomain panels (auto-generated)
  ...Object.keys(SUBDOMAIN_MAP).map(s => `https://${s}.${APEX_DOMAIN}`),
  'http://localhost:3000',
  'http://localhost:5000',
  'http://0.0.0.0:5000',
]);

const ALLOWED_ORIGIN_PATTERNS: RegExp[] = [
  /\.vercel\.app$/,
  /\.replit\.dev$/,
  /\.repl\.co$/,
  /\.replit\.app$/,
  /\.kirk\.replit\.dev$/,
  /\.riker\.replit\.dev$/,
];

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  return ALLOWED_ORIGIN_PATTERNS.some(p => p.test(origin));
}

/* ── Security headers ──────────────────────────────────────────────────── */

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self), payment=()',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.gstatic.com https://www.google.com https://www.recaptcha.net https://apis.google.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://*.googleusercontent.com https://*.firebase.com https://*.amazonaws.com",
    "connect-src 'self' https://*.firebaseio.com https://*.googleapis.com wss://*.firebaseio.com https://eatalyft.cm wss://eatalyft.cm https://*.eatalyft.cm wss://*.eatalyft.cm https://*.mesomb.com ws://localhost:3001 wss://*.replit.dev wss://*.repl.co wss://*.replit.app",
    "frame-src 'self' https://www.google.com https://www.recaptcha.net",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
};

const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0, private',
  'Pragma': 'no-cache',
  'Surrogate-Control': 'no-store',
  'Vary': 'Cookie',
};

/* ── Helpers ───────────────────────────────────────────────────────────── */

function applySecurityHeaders(response: NextResponse): void {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(k, v);
  }
}

function applyCors(response: NextResponse, origin: string | null): void {
  const allowed = isAllowedOrigin(origin);
  if (origin) {
    response.headers.set(
      'Access-Control-Allow-Origin',
      allowed ? origin : `https://${APEX_DOMAIN}`
    );
    response.headers.set('Access-Control-Allow-Credentials', 'true');
    response.headers.set('Vary', 'Origin');
  }
}

function applyNoStore(response: NextResponse): void {
  for (const [k, v] of Object.entries(NO_STORE_HEADERS)) {
    response.headers.set(k, v);
  }
}

/* ── Middleware ────────────────────────────────────────────────────────── */

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');

  /* ── 1. CORS preflight (must come first) ───────────────────────────── */
  if (request.method === 'OPTIONS' && pathname.startsWith('/api/')) {
    const allowed = isAllowedOrigin(origin);
    return new NextResponse(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': allowed ? (origin as string) : `https://${APEX_DOMAIN}`,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Max-Age': '86400',
        'Vary': 'Origin',
      },
    });
  }

  /* ── 2. HTTPS upgrade (production only) ────────────────────────────── */
  if (
    process.env.NODE_ENV === 'production' &&
    request.headers.get('x-forwarded-proto') === 'http'
  ) {
    const httpsUrl = request.nextUrl.clone();
    httpsUrl.protocol = 'https:';
    return NextResponse.redirect(httpsUrl, 301);
  }

  /* ── 3. Detect active subdomain (real or simulated for dev) ────────── */
  const realSubdomain = getSubdomain(host);
  const simulated = request.nextUrl.searchParams.get('_subdomain');
  const subdomain =
    realSubdomain ?? (process.env.NODE_ENV !== 'production' ? getDevSubdomain(host, simulated) : null);

  /* ── 4. Subdomain handling: auth-page bounce + RBAC + rewrite ──────── */
  if (subdomain) {
    // Auth pages live ONLY on apex — bounce subdomain visitors to apex login etc.
    const isApexOnlyPath = APEX_ONLY_PATHS.some(
      p => pathname === p || pathname.startsWith(p + '/')
    );
    if (isApexOnlyPath && process.env.NODE_ENV === 'production') {
      const apexUrl = new URL(`https://${APEX_DOMAIN}${pathname}${search}`);
      return NextResponse.redirect(apexUrl, 307);
    }

    // Skip auth checks for API routes and static assets — they pass through
    // and are individually protected by their own auth middleware.
    const skipAuth = pathname.startsWith('/api/') || pathname.startsWith('/_next/');

    /* ── 4a. Role-based access control (graceful degradation) ──────── */
    if (!skipAuth && isSessionConfigured()) {
      const cookie = request.cookies.get(SESSION_COOKIE)?.value;
      const claims = await verifySession(cookie);

      if (!claims) {
        // Not authenticated → bounce to the role-specific login page with return-to URL
        const loginPath = getLoginPathForSubdomain(subdomain);
        const loginUrl = new URL(`https://${APEX_DOMAIN}${loginPath}`);
        loginUrl.searchParams.set('next', `https://${subdomain}.${APEX_DOMAIN}${pathname}${search}`);
        // In dev, no real subdomain → use relative redirect
        if (process.env.NODE_ENV !== 'production') {
          const dev = request.nextUrl.clone();
          dev.pathname = loginPath;
          dev.search = `?next=${encodeURIComponent(pathname + search)}`;
          return NextResponse.redirect(dev, 307);
        }
        return NextResponse.redirect(loginUrl, 307);
      }

      if (!isRoleAllowed(subdomain, claims.role)) {
        // Authenticated but wrong role → /unauthorized on apex
        if (process.env.NODE_ENV !== 'production') {
          const dev = request.nextUrl.clone();
          dev.pathname = '/unauthorized';
          dev.search = '';
          return NextResponse.redirect(dev, 307);
        }
        return NextResponse.redirect(new URL(`https://${APEX_DOMAIN}/unauthorized`), 307);
      }
    }

    /* ── 4b. Internal route rewrite ────────────────────────────────── */
    const rewritten = rewriteForSubdomain(subdomain, pathname);
    if (rewritten) {
      const url = request.nextUrl.clone();
      url.pathname = rewritten;
      const response = NextResponse.rewrite(url);
      applySecurityHeaders(response);
      applyCors(response, origin);
      // Always no-store on subdomain panels (all are authenticated)
      applyNoStore(response);
      response.headers.set('x-eatalyft-subdomain', subdomain);
      return response;
    }
  }

  /* ── 5. Legacy apex → subdomain 301 redirect ───────────────────────── */
  if (!realSubdomain && process.env.NODE_ENV === 'production') {
    const onApex = host === APEX_DOMAIN || host === `www.${APEX_DOMAIN}`;
    if (onApex) {
      const legacy = legacyApexRedirect(pathname);
      if (legacy) {
        return NextResponse.redirect(
          buildSubdomainUrl(legacy.subdomain, legacy.cleanPath, search),
          301
        );
      }
    }
  }

  /* ── 6. Standard pass-through with headers ─────────────────────────── */
  const response = NextResponse.next();
  applySecurityHeaders(response);

  if (pathname.startsWith('/api/')) {
    applyCors(response, origin);
  }

  if (isProtectedPath(pathname)) {
    applyNoStore(response);
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Apply to all routes except Next.js internals and common static assets.
     * We exclude image extensions and font/media files via the negative lookahead.
     */
    '/((?!_next/static|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|woff2?|ttf|eot|mp3|mp4|wav)).*)',
  ],
};
