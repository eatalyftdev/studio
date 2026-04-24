import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Route prefixes that serve authenticated pages.
 * These get Cache-Control: no-store so browsers cannot restore
 * a logged-out user's session from the back-forward cache.
 */
const PROTECTED_PREFIXES = [
  '/admin',
  '/driver',
  '/agent',
  '/vendor',
  '/dispatch',
  '/agency',
  '/station',
  '/hotel',
  '/handyman',
  '/nanny',
  '/influencer',
  '/dashboard',
  '/profile',
  '/ledger',
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
  );

  const response = NextResponse.next();

  if (isProtected) {
    response.headers.set(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, max-age=0, private'
    );
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Surrogate-Control', 'no-store');
    response.headers.set('Vary', 'Cookie');
  }

  return response;
}

export const config = {
  /*
   * Apply to all routes except Next.js internals, static assets,
   * and common media/font file extensions.
   */
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|woff2?|ttf|eot|mp3|mp4|wav)).*)',
  ],
};
