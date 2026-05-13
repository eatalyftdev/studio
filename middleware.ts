/**
 * @fileOverview EataLyft Horizon — Next.js Edge Middleware
 *
 * Responsibilities (in order):
 *   1. Subdomain detection + URL rewrite to internal panel routes
 *      (admin.eatalyft.cm/dashboard → /admin/dashboard)
 *   2. Role-based access control via signed session cookie (HS256 JWT)
 *      verified at the edge with `jose`. Unauth → role-specific login page.
 *      Wrong role → /unauthorized.
 *   3. Auth-page bypass: login/signup pages are NEVER blocked, preventing
 *      infinite redirect loops.
 *   4. Role-based login redirect: unauthenticated requests are bounced to the
 *      role-specific login page which lands directly on the role dashboard.
 *   5. Legacy apex → subdomain 301 redirects
 *      (eatalyft.cm/admin/dashboard → admin.eatalyft.cm/dashboard)
 *   6. CORS preflight handling on /api/*
 *   7. Strict security headers on every response
 *   8. Cache-Control: no-store on authenticated pages (prevents bfcache leaks)
 *   9. HTTP → HTTPS upgrade in production
 *
 * Graceful degradation: when SESSION_JWT_SECRET is not configured, role
 * enforcement is skipped (warn-and-allow) so the app keeps working until the
 * secret is added. Rewrites and redirects continue to function.
 *
 * Runs on Next.js edge runtime — no Node.js APIs.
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
  isAuthPageForSubdomain,
  APEX_ONLY_PATHS,
  SUBDOMAIN_MAP,
} from './src/lib/subdomains';
import { verifySession, SESSION_COOKIE, isSessionConfigured } from './src/lib/session-jwt';

/* ── CORS allow-list ───────────────────────────────────────────────────── */

const ALLOWED_ORIGINS = new Set([
  `https://${APEX_DOMAIN}`,
  `https://www.${APEX_DOMAIN}`,
  `https://dev.${APEX_DOMAIN}`,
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

/**
 * Build the login redirect URL for an unauthenticated user.
 *
 * In development (no real subdomains): redirects to the login path on the
 * current origin, redirecting cleanly to the role login page.
 *
 * In production: redirects to the apex login URL.
 */
function buildLoginRedirect(
  request: NextRequest,
  subdomain: string,
  pathname: string,
  search: string
): NextResponse {
  const loginPath = getLoginPathForSubdomain(subdomain);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const dev = request.nextUrl.clone();
    dev.pathname = loginPath;
    dev.search = '';
    return NextResponse.redirect(dev, 307);
  }

  const loginUrl = new URL(`https://${APEX_DOMAIN}${loginPath}`);
  return NextResponse.redirect(loginUrl, 307);
}

/* ── Middleware ────────────────────────────────────────────────────────── */

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');

  /* ── 1. CORS preflight ────────────────────────────────────────────── */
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

  /* ── 3. Detect active subdomain ────────────────────────────────────── */
  const realSubdomain = getSubdomain(host);
  const simulated = request.nextUrl.searchParams.get('_subdomain');
  const subdomain =
    realSubdomain ?? (process.env.NODE_ENV !== 'production' ? getDevSubdomain(host, simulated) : null);

  /* ── 4. Skip for public/auth paths ──────────────────────────────────── */
  // Static assets and specific public paths bypass middleware
  if (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/static/') ||
    pathname.startsWith('/api/auth') ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt'
  ) {
    return NextResponse.next();
  }

  // Check if it's an auth page for the current subdomain (login, signup)
  if (subdomain && isAuthPageForSubdomain(subdomain, pathname)) {
    const response = rewriteForSubdomain(subdomain, pathname) 
      ? NextResponse.rewrite(new URL(rewriteForSubdomain(subdomain, pathname)!, request.url))
      : NextResponse.next();
    applySecurityHeaders(response);
    return response;
  }

  /* ── 5. Auth & Role Access Check ────────────────────────────────────── */
  if (isSessionConfigured()) {
    const cookie = request.cookies.get(SESSION_COOKIE)?.value;
    const claims = await verifySession(cookie);

    // ── 5a. Not Authenticated ────────────────────────────────────────
    if (!claims) {
      // If path is protected, redirect to login
      if (isProtectedPath(pathname) || subdomain) {
        const loginPath = subdomain ? getLoginPathForSubdomain(subdomain) : '/login';
        const redirectUrl = new URL(loginPath, request.url);
        if (pathname !== '/' && pathname !== loginPath) {
          redirectUrl.searchParams.set('next', pathname + search);
        }
        const redirect = NextResponse.redirect(redirectUrl);
        applySecurityHeaders(redirect);
        return redirect;
      }
      return NextResponse.next();
    }

    // ── 5b. Authenticated: Role Check ───────────────────────────────
    const userRole = claims.role;

    if (subdomain) {
      if (!isRoleAllowed(subdomain, userRole)) {
        // Wrong subdomain for role -> redirect to correct one
        const correctRoleConfig = Object.values(SUBDOMAIN_MAP).find(cfg => cfg.roles.includes(userRole));
        if (correctRoleConfig) {
          // Find the subdomain key
          const correctSub = Object.keys(SUBDOMAIN_MAP).find(k => SUBDOMAIN_MAP[k] === correctRoleConfig);
          if (correctSub) {
            const targetUrl = buildSubdomainUrl(correctSub, '/dashboard');
            return NextResponse.redirect(new URL(targetUrl));
          }
        }
        // Fallback to apex unauthorized
        return NextResponse.redirect(new URL(`https://${APEX_DOMAIN}/unauthorized`));
      }
    } else {
      // On Apex domain, check if user should be on a subdomain
      const roleConfig = Object.values(SUBDOMAIN_MAP).find(cfg => cfg.roles.includes(userRole));
      if (roleConfig && isProtectedPath(pathname)) {
         const correctSub = Object.keys(SUBDOMAIN_MAP).find(k => SUBDOMAIN_MAP[k] === roleConfig);
         if (correctSub) {
           const targetUrl = buildSubdomainUrl(correctSub, pathname === '/' ? '/dashboard' : pathname);
           return NextResponse.redirect(new URL(targetUrl));
         }
      }
    }
  }

  /* ── 6. Final Routing (Rewrite or Pass-through) ───────────────────── */
  if (subdomain) {
    const rewritten = rewriteForSubdomain(subdomain, pathname);
    if (rewritten) {
      const url = request.nextUrl.clone();
      url.pathname = rewritten;
      const response = NextResponse.rewrite(url);
      applySecurityHeaders(response);
      applyCors(response, origin);
      applyNoStore(response);
      response.headers.set('x-eatalyft-subdomain', subdomain);
      return response;
    }
  }

  const response = NextResponse.next();
  applySecurityHeaders(response);
  if (pathname.startsWith('/api/')) applyCors(response, origin);
  if (isProtectedPath(pathname)) applyNoStore(response);
  return response;
}


export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|woff2?|ttf|eot|mp3|mp4|wav)).*)',
  ],
};
