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
  // Canonical roles
  customer:        '/user/dashboard',
  user:            '/user/dashboard',
  driver:          '/driver/dashboard',
  agent:           '/agent/dashboard',
  admin:           '/admin/dashboard',
  superadmin:      '/admin/dashboard',
  superAdmin:      '/admin/dashboard',
  super_admin:     '/admin/dashboard',
  vendor:          '/vendor/dashboard',
  staff:           '/staff/dashboard',
  hotel:           '/hotel/dashboard',
  handyman:        '/handyman/dashboard',
  bus_operator:    '/agency/dashboard',
  store:           '/vendor/dashboard',
  shop:            '/vendor/dashboard',
  // Extended roles
  creator:         '/creator/dashboard',
  influencer:      '/creator/dashboard',
  accountant:      '/ledger/dashboard',
  ledger:          '/ledger/dashboard',
  dispatch:        '/dispatch/dashboard',
  dispatcher:      '/dispatch/dashboard',
  agency:          '/agency/dashboard',
  agency_manager:  '/agency/dashboard',
  sub_agent:       '/station/dashboard',
  nanny:           '/nanny/dashboard',
  station:         '/station/dashboard',
  support:         '/admin/dashboard',
  realtor:         '/realtor/dashboard',
  owner:           '/realtor/dashboard',
};

/** Every recognized role → its login page URL. */
export const ROLE_LOGIN_MAP: Record<string, string> = {
  // Canonical roles
  customer:        '/user/login',
  user:            '/user/login',
  driver:          '/driver/login',
  agent:           '/agent/login',
  admin:           '/admin/login',
  superadmin:      '/admin/login',
  superAdmin:      '/admin/login',
  super_admin:     '/admin/login',
  vendor:          '/vendor/login',
  staff:           '/staff/login',
  hotel:           '/hotel/login',
  handyman:        '/handyman/login',
  bus_operator:    '/agency/login',
  store:           '/vendor/login',
  shop:            '/vendor/login',
  // Extended roles
  creator:         '/creator/login',
  influencer:      '/creator/login',
  accountant:      '/ledger/login',
  ledger:          '/ledger/login',
  dispatch:        '/dispatch/login',
  dispatcher:      '/dispatch/login',
  agency:          '/agency/login',
  agency_manager:  '/agency/login',
  sub_agent:       '/station/login',
  nanny:           '/nanny/login',
  station:         '/station/login',
  support:         '/admin/login',
  realtor:         '/realtor/login',
  owner:           '/realtor/login',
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
  if (pathname.startsWith('/dispatch'))   return '/dispatch/login';
  if (pathname.startsWith('/agency'))     return '/agency/login';
  if (pathname.startsWith('/hotel'))      return '/hotel/login';
  if (pathname.startsWith('/handyman'))   return '/handyman/login';
  if (pathname.startsWith('/nanny'))      return '/nanny/login';
  if (pathname.startsWith('/station'))    return '/station/login';
  if (pathname.startsWith('/ledger'))     return '/ledger/login';
  if (pathname.startsWith('/creator'))    return '/creator/login';
  if (pathname.startsWith('/bus'))        return '/agency/login';
  if (pathname.startsWith('/store'))      return '/vendor/login';
  if (pathname.startsWith('/shop'))       return '/vendor/login';
  if (pathname.startsWith('/staff'))      return '/staff/login';
  if (pathname.startsWith('/realtor'))    return '/realtor/login';
  if (pathname.startsWith('/user'))       return '/user/login';
  if (pathname.startsWith('/dashboard'))  return '/user/login';
  return '/user/login';
}

/**
 * Get the dashboard URL for a role, with a safe fallback.
 * Unknown roles land on /user/login.
 */
export function getDashboardForRole(role: string | null | undefined): string {
  if (!role) return '/user/login';
  return ROLE_DASHBOARD_MAP[role] ?? '/user/dashboard';
}
