/**
 * @fileOverview EataLyft — Centralized Role Routing Map
 *
 * Single source of truth for:
 *   - ROLE_DASHBOARD_MAP  → where each role lands after login
 *   - ROLE_LOGIN_MAP      → which login page each role uses
 *   - getLoginPathForRoute → derive login URL from a protected pathname
 *   - getDashboardForRole  → safe lookup with 'user' fallback
 *
 * Edge-runtime safe: no imports, no Node.js APIs.
 */

/** Every recognized role → its post-login dashboard URL. */
export const ROLE_DASHBOARD_MAP: Record<string, string> = {
  user:            '/',
  driver:          '/driver/dashboard',
  agent:           '/agent/dashboard',
  admin:           '/admin',
  superAdmin:      '/admin',
  super_admin:     '/admin',
  vendor:          '/vendor',
  creator:         '/creators/dashboard',
  influencer:      '/creators/dashboard',
  accountant:      '/ledger',
  dispatch:        '/dispatch',
  dispatcher:      '/dispatch',
  agency:          '/agency',
  agency_manager:  '/agency',
  sub_agent:       '/agency',
  hotel:           '/hotel/dashboard',
  handyman:        '/handyman/dashboard',
  nanny:           '/nanny/dashboard',
  station:         '/station/dashboard',
  support:         '/admin',
};

/** Every recognized role → its login page URL. */
export const ROLE_LOGIN_MAP: Record<string, string> = {
  user:            '/login',
  driver:          '/driver/login',
  agent:           '/agent/login',
  admin:           '/admin/login',
  superAdmin:      '/admin/login',
  super_admin:     '/admin/login',
  vendor:          '/vendor/login',
  creator:         '/creators/login',
  influencer:      '/creators/login',
  accountant:      '/login',
  dispatch:        '/login/dispatch',
  dispatcher:      '/login/dispatch',
  agency:          '/signup/agency/login',
  agency_manager:  '/signup/agency/login',
  sub_agent:       '/signup/agency/login',
  hotel:           '/login/hotel',
  handyman:        '/login/handyman',
  nanny:           '/login/nanny',
  station:         '/login',
  support:         '/login',
};

/**
 * Derive the correct login page from the protected route being accessed.
 * Used by middleware to send unauthenticated visitors to the right form.
 */
export function getLoginPathForRoute(pathname: string): string {
  if (pathname.startsWith('/admin'))      return '/admin/login';
  if (pathname.startsWith('/driver'))     return '/driver/login';
  if (pathname.startsWith('/agent'))      return '/agent/login';
  if (pathname.startsWith('/vendor'))     return '/vendor/login';
  if (pathname.startsWith('/dispatch'))   return '/login/dispatch';
  if (pathname.startsWith('/agency'))     return '/signup/agency/login';
  if (pathname.startsWith('/hotel'))      return '/login/hotel';
  if (pathname.startsWith('/handyman'))   return '/login/handyman';
  if (pathname.startsWith('/nanny'))      return '/login/nanny';
  if (pathname.startsWith('/station'))    return '/login';
  if (pathname.startsWith('/ledger'))     return '/login';
  if (
    pathname.startsWith('/creators') ||
    pathname.startsWith('/influencer')
  ) return '/creators/login';
  return '/login';
}

/**
 * Get the dashboard URL for a role, with a safe fallback.
 * Unknown roles land on '/' (customer home).
 */
export function getDashboardForRole(role: string | null | undefined): string {
  if (!role) return '/login';
  return ROLE_DASHBOARD_MAP[role] ?? '/';
}
