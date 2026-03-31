/**
 * @fileOverview EataLyft Horizon — Next.js Edge Middleware
 *
 * Applies security headers to every response and enforces strict CORS
 * on all /api/* routes. Runs on Vercel's edge runtime (no Node.js APIs).
 *
 * Rate limiting is enforced per-route in API handlers via serverRateLimit()
 * (see src/lib/api-auth.ts). Stateful limits require a Node.js context.
 */

import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_ORIGINS = new Set([
  'https://eatalyft.cm',
  'https://www.eatalyft.cm',
  'https://dev.eatalyft.cm',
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

/** Security headers applied to every response */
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
    "connect-src 'self' https://*.firebaseio.com https://*.googleapis.com wss://*.firebaseio.com https://eatalyft.cm wss://eatalyft.cm https://*.mesomb.com ws://localhost:3001 wss://*.replit.dev wss://*.repl.co wss://*.replit.app",
    "frame-src 'self' https://www.google.com https://www.recaptcha.net",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
};

export function middleware(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const origin = request.headers.get('origin');

  /* ── Preflight (CORS) ──────────────────────────────────────────────── */
  if (request.method === 'OPTIONS' && pathname.startsWith('/api/')) {
    const allowed = isAllowedOrigin(origin);
    return new NextResponse(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': allowed ? (origin as string) : 'https://eatalyft.cm',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Max-Age': '86400',
        'Vary': 'Origin',
      },
    });
  }

  /* ── Standard request — attach security headers ────────────────────── */
  const response = NextResponse.next();

  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }

  /* ── CORS for API routes ────────────────────────────────────────────── */
  if (pathname.startsWith('/api/')) {
    const allowed = isAllowedOrigin(origin);
    if (origin) {
      response.headers.set(
        'Access-Control-Allow-Origin',
        allowed ? origin : 'https://eatalyft.cm'
      );
      response.headers.set('Access-Control-Allow-Credentials', 'true');
      response.headers.set('Vary', 'Origin');
    }
  }

  /* ── Block non-HTTPS in production ─────────────────────────────────── */
  if (
    process.env.NODE_ENV === 'production' &&
    request.headers.get('x-forwarded-proto') === 'http'
  ) {
    const httpsUrl = request.nextUrl.clone();
    httpsUrl.protocol = 'https:';
    return NextResponse.redirect(httpsUrl, 301);
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)',
  ],
};
