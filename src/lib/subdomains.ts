/**
 * @fileOverview EataLyft — Apex Domain Routing Configuration
 * 
 * Helper functions for path-based role routing.
 */

import { ROLE_REGISTRY } from '../config/roles';

export const APEX_DOMAIN = process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm';

/**
 * Path prefixes that serve authenticated pages (cache-control no-store).
 */
export const PROTECTED_PREFIXES = [
  ...Object.values(ROLE_REGISTRY).map(r => r.dashboard_path),
  '/dashboard',
  '/profile',
  '/wallet',
  '/notifications',
  '/history',
  '/chat',
  '/settings',
  // User app routes (require customer role). /gift-cards and /esim are
  // PUBLIC guest pages (see middleware PASSTHROUGH_PREFIXES), not protected.
  '/bus',
  '/parcel',
  '/food',
  '/games',
  '/hotels',
  '/handyman',
  '/nanny',
  '/creator',
  '/shop',
].filter((v, i, a) => a.indexOf(v) === i);

/**
 * Public marketing page prefixes (no auth required, SEO-indexed).
 * These are marketing pages under /services/* that anyone can access.
 */
export const PUBLIC_MARKETING_PREFIXES = [
  '/services',
];

/**
 * Public tracking page (rate-limited, non-guessable IDs).
 * The tracking page is public but rate-limited and uses non-guessable IDs.
 */
export const PUBLIC_TRACKING_PREFIXES = [
  '/track',
];

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
  );
}

/**
 * Check if a path is a public marketing page (no auth required).
 */
export function isPublicMarketingPath(pathname: string): boolean {
  return PUBLIC_MARKETING_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
  );
}

/**
 * Check if a path is a public tracking page (rate-limited, non-guessable IDs).
 */
export function isPublicTrackingPath(pathname: string): boolean {
  return PUBLIC_TRACKING_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
  );
}

/** 
 * Validate a next redirect param to prevent open-redirect attacks.
 */
export function sanitizeNextParam(next: string | null | undefined): string | null {
  if (!next) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return null;
  }
  if (decoded.startsWith('/') && !decoded.startsWith('//')) {
    return decoded;
  }
  return null;
}