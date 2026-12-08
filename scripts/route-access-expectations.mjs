#!/usr/bin/env node
/**
 * Route-access expectations — mirrors the rules in src/lib/route-policy.ts
 * (the single route-policy module) so the access audit can compare live
 * behaviour against policy. Every entry here should track route-policy.ts;
 * tests/route-access-expectations.test.ts cross-checks a sample.
 *
 * Actor roles (canonical): customer, admin, superadmin, vendor, driver,
 * agent, staff, hotel, handyman, bus_operator(agency), store, creator,
 * nanny, dispatch, agency, station(sub_agent), ledger, accountant,
 * realtor, owner.
 *
 * Outcome values:
 *   'public'   - open with no session (200, not a login redirect)
 *   'allow'    - session required, granted (200 or a friendly redirect)
 *   'login'    - session required, denied → login page
 *   'blocked'  - session required, denied → 403 / Unauthorized / Forbidden
 *   'redirect' - session required, denied → redirected elsewhere (e.g. a
 *                non-partner on /hotel/* → /hotels)
 */

// Public exact paths (route-policy.ts PUBLIC_EXACT).
const PUBLIC_EXACT = new Set([
  '/', '/about', '/contact', '/faq', '/blog', '/tracking', '/gift-cards',
  '/esim', '/services', '/billpay', '/privacy', '/terms', '/cookie-policy',
  '/forgot-password', '/verify-email', '/verify', '/unauthorized',
  '/session-expired', '/app-entry',
]);

// Public prefixes (route-policy.ts PUBLIC_PREFIXES).
const PUBLIC_PREFIXES = ['/blog/', '/services/', '/track/'];

// Protected prefixes + exact dashboard paths (route-policy.ts PROTECTED_PREFIXES,
// which spreads ROLE_DASHBOARD_PATHS).
const PROTECTED_PREFIXES = [
  '/dashboard', '/vendor/dashboard', '/driver/dashboard', '/agent/dashboard',
  '/agency/dashboard', '/station/dashboard', '/dispatch/dashboard', '/ledger/dashboard',
  '/hotel/dashboard', '/handyman/dashboard', '/nanny/dashboard', '/creator/dashboard',
  '/realtor/dashboard', '/staff/dashboard', '/admin/dashboard', '/profile', '/wallet',
  '/notifications', '/history', '/chat', '/settings', '/bus', '/parcel', '/ride',
  '/food', '/realty', '/games', '/hotels', '/handyman', '/nanny', '/creator', '/user',
];

// Panel prefix → roles allowed beyond superadmin/admin (route-policy.ts PANEL_ACCESS).
const PANEL_ACCESS = {
  '/admin': ['support', 'accountant'],
  '/user': ['customer'],
  '/vendor': ['vendor'],
  '/driver': ['driver'],
  '/agent': ['agent'],
  '/agency': ['agency'],
  '/station': ['sub_agent'],
  '/dispatch': ['dispatch'],
  '/ledger': ['accountant'],
  '/hotel': ['hotel'],
  '/handyman': ['handyman', 'customer'],
  '/nanny': ['nanny', 'customer'],
  '/creator': ['creator', 'customer'],
  '/realtor': ['realtor'],
  '/staff': ['staff', 'support'],
  '/bus': ['customer'],
  '/parcel': ['customer'],
  '/food': ['customer'],
  '/games': ['customer'],
  '/wallet': ['customer'],
  '/hotels': ['customer'],
};
const FULL_ACCESS_ROLES = new Set(['superadmin', 'admin']);

// Friendly redirect instead of 403 (route-policy.ts REDIRECT_INSTEAD_OF_FORBIDDEN).
const FRIENDLY_REDIRECT = new Map([['/hotel', '/hotels']]);

function segments(p) {
  return p.split('?')[0].split('#')[0].split('/').filter(Boolean);
}

function firstSegment(p) {
  const s = segments(p);
  return s.length ? '/' + s[0] : null;
}

function matchesPrefix(p, prefixes) {
  return prefixes.some((x) => p === x || p.startsWith(x + '/'));
}

function isPublicPath(p) {
  if (PUBLIC_EXACT.has(p)) return true;
  if (matchesPrefix(p, PUBLIC_PREFIXES)) return true;
  // marketing service pages /services/{slug}-service and dynamic tails
  if (p.startsWith('/services/')) return true;
  return false;
}

function isAuthPage(p) {
  if (/^\/(login|signup|auth|forgot-password|verify-email|verify|session-expired|launch|maintenance|benton|settle|app-entry)(\/|$)/.test(p)) return true;
  return /^\/(user|driver|vendor|agent|agency|hotel|handyman|nanny|creator|dispatch|ledger|station|admin|realtor|staff)\/(login|signup|otp)/.test(p);
}

function isProtectedPath(p) {
  return matchesPrefix(p, PROTECTED_PREFIXES);
}

function isAdminPath(p) {
  return p === '/admin' || p.startsWith('/admin/');
}

function requiresAuth(p) {
  if (isAuthPage(p)) return false;
  return isProtectedPath(p) || isAdminPath(p);
}

function panelPrefixForPath(p) {
  const seg = firstSegment(p);
  return seg && Object.prototype.hasOwnProperty.call(PANEL_ACCESS, seg) ? seg : null;
}

function canonicalRole(role) {
  const aliases = {
    influencer: 'creator', shop: 'vendor', store: 'vendor',
    station: 'sub_agent', sub_agent: 'sub_agent', bus_operator: 'agency',
    ledger: 'accountant', owner: 'realtor', hotel_manager: 'hotel',
    delivery_agent: 'agent', user: 'customer',
  };
  return aliases[role] ?? role;
}

function canAccess(role, p) {
  const prefix = panelPrefixForPath(p);
  if (!prefix) return true; // not a paneled route: public chrome routes are open once authed
  const c = canonicalRole(role);
  if (FULL_ACCESS_ROLES.has(c)) return true;
  return (PANEL_ACCESS[prefix] ?? []).includes(c);
}

function friendlyRedirect(p) {
  for (const [prefix, to] of FRIENDLY_REDIRECT) {
    if (p === prefix || p.startsWith(prefix + '/')) return to;
  }
  return null;
}

/**
 * Expected outcome for an actor on a pathname.
 * actor: null = anonymous; otherwise a canonical role string.
 */
export function expectedFor(actor, p) {
  if (!requiresAuth(p)) return 'public';
  if (!actor) return 'login';
  // Any authenticated session may reach the change-password path.
  if (p === '/admin/change-password') return 'allow';
  if (!canAccess(actor, p)) {
    const to = friendlyRedirect(p);
    return to ? 'redirect' : 'blocked';
  }
  return 'allow';
}

export { PANEL_ACCESS, PROTECTED_PREFIXES, PUBLIC_EXACT, PUBLIC_PREFIXES, isAuthPage, isPublicPath };
export default { expectedFor, requiresAuth, isAuthPage, isPublicPath };


