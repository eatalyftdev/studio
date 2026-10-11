/**
 * Route classification — ONE config for the whole system.
 *
 * `public`  — marketing / site / legal / discovery pages. These render the
 *             floating PublicNav on mobile and have exactly ONE scroller
 *             (the document).
 * `app`     — the signed-in customer web app (BottomNav + headers). PublicNav
 *             must NEVER mount here.
 * `panel`   — every ops panel (admin/agency/vendor/driver/agent/hotel/…).
 *             Panels render PanelShell (which may own ONE inner scroller) and
 *             must NEVER mount PublicNav or BottomNav.
 *
 * Anything not matched is `unknown` — the route-classification test fails on
 * `unknown` so new routes are classified deliberately, never by accident.
 */
export type RouteKind = 'public' | 'app' | 'panel' | 'unknown';

const PUBLIC_PREFIXES = [
  '/',
  '/about',
  '/blog',
  '/contact',
  '/cookie-policy',
  '/faq',
  '/gallery',
  '/listings',
  '/marketing',
  '/offers',
  '/payments',
  '/privacy',
  '/services',
  '/status',
  '/terms',
  '/travel',
  '/trips',
  '/realty',
  // Public guest pages (no session): product discovery anyone can browse.
  // Moved here from APP_PREFIXES — they render public chrome, never BottomNav.
  '/esim',
  '/gift-cards',
  // Public tracking: the ONE app route that stays open. IDs are
  // non-guessable, the response is minimal (status/timeline/ETA) and the
  // route is rate-limited — see src/lib/subdomains.ts PUBLIC_TRACKING_PREFIXES.
  '/track',
  // Transitional / entry routes — they render public chrome, never BottomNav
  // or PanelShell, so they classify as `public`.
  '/canceled',
  '/history',
  '/kyc',
  '/payment',
  '/payout',
  '/service-unavailable',
  '/unauthorized',
];

const APP_PREFIXES = [
  '/user',
  '/profile',
  '/wallet',
  '/ride',
  '/parcel',
  '/bus',
  '/food',
  '/games',
  '/hotels',
  '/checkout',
  '/chat',
  '/cart',
  '/scan',
  '/notifications',
];

const PANEL_PREFIXES = [
  '/admin',
  '/agency',
  '/vendor',
  '/driver',
  '/agent',
  '/hotel',
  '/handyman',
  '/nanny',
  '/realtor',
  '/creator',
  '/dispatch',
  '/ledger',
  '/station',
  '/staff',
];

function matches(pathname: string, prefixes: string[]): boolean {
  if (prefixes.includes(pathname)) return true;
  return prefixes.some((p) => p !== '/' && (pathname === p || pathname.startsWith(`${p}/`)));
}

/** Auth/entry pages. They render the public chrome (never BottomNav/PanelShell). */
const AUTH_PREFIXES = [
  '/login',
  '/signup',
  '/auth',
  '/forgot-password',
  '/verify-email',
  '/verify',
  '/session-expired',
  '/launch',
  '/maintenance',
  '/bento',
  '/settle',
  '/app-entry',
];

export function classifyRoute(pathname: string): RouteKind {
  const path = pathname.split('?')[0].split('#')[0] || '/';
  if (matches(path, PANEL_PREFIXES)) return 'panel';
  if (matches(path, APP_PREFIXES)) return 'app';
  if (AUTH_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}-`))) return 'public';
  // Role login/signup pages (e.g. /driver/login) belong to their panel.
  if (/^\/(driver|vendor|agent|agency|hotel|handyman|nanny|creator|dispatch|ledger|station|admin|realtor)\/(login|signup|otp)/.test(path)) return 'panel';
  if (matches(path, PUBLIC_PREFIXES)) return 'public';
  return 'unknown';
}

export function isPublicRoute(pathname: string): boolean {
  return classifyRoute(pathname) === 'public';
}
