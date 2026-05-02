/**
 * @fileOverview EataLyft — Centralized Auth Redirect Utilities
 *
 * Single source of truth for:
 *   - Validating `?next=` redirect targets (open-redirect prevention)
 *   - Building login URLs that preserve the intended destination
 *   - Reading/clearing the intended destination after login
 *
 * Edge-runtime safe — no Node.js APIs, no `window` at module scope.
 */

const APEX = (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_APEX_DOMAIN) || 'eatalyft.cm';

/* ── Auth pages that should never appear as a `?next=` target ───────────── */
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
 * Returns true when `next` is a safe redirect target (same-origin or our domains).
 * Prevents open-redirect attacks and avoids looping back to auth pages.
 */
export function isSafeNextPath(next: string | null | undefined): boolean {
  if (!next) return false;

  // Relative path (must start with single slash, not double slash)
  if (next.startsWith('/') && !next.startsWith('//')) {
    if (API_PREFIXES.some(p => next.startsWith(p))) return false;
    if (AUTH_PREFIXES.some(p => next === p || next.startsWith(p + '?') || next.startsWith(p + '/'))) return false;
    return true;
  }

  // Full URL — only allow our own domains
  try {
    const url = new URL(next);
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      (url.hostname === APEX || url.hostname.endsWith('.' + APEX))
    );
  } catch {
    return false;
  }
}

/**
 * Builds the login URL for a protected page, preserving `pathname` as `?next=`.
 *
 * @param loginPath  The login page path (e.g. '/login', '/admin/login').
 * @param nextPath   The intended destination. Defaults to `window.location.pathname + search`.
 */
export function buildLoginRedirect(loginPath = '/login', nextPath?: string): string {
  const target =
    nextPath ??
    (typeof window !== 'undefined'
      ? window.location.pathname + window.location.search
      : '/');

  if (!isSafeNextPath(target)) return loginPath;
  return `${loginPath}?next=${encodeURIComponent(target)}`;
}

/**
 * Reads the intended destination after login from:
 *   1. `?next=` query parameter in the current URL
 *   2. `localStorage.redirect_after_login` (set by deep-link pages)
 *
 * Returns null when no safe target is found.
 */
export function getRedirectAfterLogin(): string | null {
  if (typeof window === 'undefined') return null;

  const nextParam = new URLSearchParams(window.location.search).get('next');
  if (nextParam && isSafeNextPath(nextParam)) return nextParam;

  try {
    const saved = localStorage.getItem('redirect_after_login');
    if (saved && isSafeNextPath(saved)) return saved;
  } catch {}

  return null;
}

/** Clears the saved post-login redirect from localStorage. */
export function clearRedirectAfterLogin(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('redirect_after_login');
  } catch {}
}

/**
 * Saves an intended path to localStorage so it survives navigation to the login page.
 * Only saves safe paths.
 */
export function saveRedirectAfterLogin(path: string): void {
  if (typeof window === 'undefined') return;
  if (!isSafeNextPath(path)) return;
  try {
    localStorage.setItem('redirect_after_login', path);
  } catch {}
}
