/**
 * @fileOverview EataLyft — Apex Domain Routing Configuration
 * 
 * Helper functions for path-based role routing.
 */

import { ROLE_REGISTRY } from '../config/roles';

export const APEX_DOMAIN = process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm';

/** Path prefixes that serve authenticated pages (cache-control no-store). */
export const PROTECTED_PREFIXES = [
  ...Object.values(ROLE_REGISTRY).map(r => r.dashboard_path),
  '/dashboard',
  '/profile',
  '/wallet',
  '/notifications',
  '/history',
  '/chat',
  '/settings',
].filter((v, i, a) => a.indexOf(v) === i);

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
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
