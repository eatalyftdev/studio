/**
 * @fileOverview EataLyft — Auth Redirect Utilities
 *
 * Provides safe URL validation only. All ?next= redirect logic has been
 * removed — login always routes to the role-based dashboard.
 *
 * Edge-runtime safe — no Node.js APIs, no `window` at module scope.
 */

const APEX = (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_APEX_DOMAIN) || 'eatalyft.cm';

const AUTH_PREFIXES = [
  '/login',
  '/signup',
  '/forgot-password',
  '/verify-email',
  '/verify',
  '/admin/login',
  '/driver/login',
  '/agent/login',
  '/vendor/login',
  '/login/dispatch',
  '/login/hotel',
  '/login/handyman',
  '/login/nanny',
  '/signup/agency',
  '/creators/login',
];

const API_PREFIXES = ['/api/', '/_next/', '/static/'];

/**
 * Returns true when `path` is a safe internal URL (same-origin or our domains).
 * Prevents open-redirect attacks.
 */
export function isSafeNextPath(path: string | null | undefined): boolean {
  if (!path) return false;

  if (path.startsWith('/') && !path.startsWith('//')) {
    if (API_PREFIXES.some(p => path.startsWith(p))) return false;
    if (AUTH_PREFIXES.some(p => path === p || path.startsWith(p + '?') || path.startsWith(p + '/'))) return false;
    return true;
  }

  try {
    const url = new URL(path);
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      (url.hostname === APEX || url.hostname.endsWith('.' + APEX))
    );
  } catch {
    return false;
  }
}

/**
 * Returns the login path directly — kept for import compatibility.
 * Never appends query params.
 */
export function buildLoginRedirect(loginPath = '/login', _nextPath?: string): string {
  return loginPath;
}

/** No-op — retained for import compatibility. */
export function getRedirectAfterLogin(): string | null {
  return null;
}

/** No-op — retained for import compatibility. */
export function clearRedirectAfterLogin(): void {}

/** No-op — retained for import compatibility. */
export function saveRedirectAfterLogin(_path: string): void {}
