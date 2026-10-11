/**
 * @fileOverview EataLyft — Panel access guard (single source of truth).
 *
 * ONE guard order + ONE redirect rule for middleware AND client guards:
 *   1. public path                → allow
 *   2. unauthenticated            → that path's login page (getLoginPathForRoute)
 *   3. authenticated + wrong role → /unauthorized (403) — NEVER a login page
 *   4. mustChangePassword flag    → /admin/change-password (except on it itself)
 *
 * Role comparisons ALWAYS canonicalise both sides (see role-canonical) so
 * `super_admin` / `superAdmin` / `superadmin` can never disagree between the
 * session cookie, middleware, and layout guards.
 *
 * Edge-runtime + client safe: imports only pure modules (role-canonical,
 * role-routes, subdomains) — no Node.js APIs, no firebase-admin.
 */
import { canonicalRole } from './role-canonical';
import { getLoginPathForRoute } from '../role-routes';
import { isProtectedPath } from '../subdomains';

/** Path users with must_change_password=true are redirected to. */
export const CHANGE_PASSWORD_PATH = '/admin/change-password';

/** Roles that may open EVERY panel (legacy parity: super-admins everywhere). */
const FULL_ACCESS_ROLES = ['superadmin', 'admin'];

/**
 * Panel path prefix → roles allowed beyond FULL_ACCESS_ROLES.
 * Values are canonical (run through canonicalRole before compare).
 */
const PANEL_ACCESS: Record<string, string[]> = {
  '/admin':     ['support', 'accountant'],
  '/user':      ['customer'],
  '/vendor':    ['vendor'],
  '/driver':    ['driver'],
  '/agent':     ['agent'],
  '/agency':    ['agency'],
  '/station':   ['sub_agent'],
  '/dispatch':  ['dispatch'],
  '/ledger':    ['accountant'],   // canonicalRole('ledger') === 'accountant'
  '/hotel':     ['hotel'],
  // Customer-reachable service panels keep their role AND 'customer'.
  '/handyman':  ['handyman', 'customer'],
  '/nanny':     ['nanny', 'customer'],
  '/creator':   ['creator', 'customer'],
  '/influencer':['creator'],
  '/shop':      ['vendor', 'customer'],
  '/realtor':   ['realtor'],
  '/staff':     ['staff', 'support'],
  '/store':     ['store'],
  // User app routes that have no panel counterpart (customer only).
  '/bus':       ['customer'],
  '/parcel':    ['customer'],
  '/food':      ['customer'],
  '/games':     ['customer'],
  '/wallet':    ['customer'],
  '/hotels':    ['customer'],
  // /gift-cards and /esim are PUBLIC guest pages, not protected panels —
  // no entry here by design (see middleware passthrough + subdomains.ts).
};

/** Admin subtree is fully auth-protected (bare + every subpage), minus its public auth pages. */
export function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

/** True when the path requires a verified session. */
export function requiresAuth(pathname: string): boolean {
  return isProtectedPath(pathname) || isAdminPath(pathname);
}

/** First path segment when it is a known panel prefix, else null. */
export function panelPrefixForPath(pathname: string): string | null {
  const seg = '/' + (pathname.split('/')[1] ?? '');
  return Object.prototype.hasOwnProperty.call(PANEL_ACCESS, seg) ? seg : null;
}

/** Can this (canonicalised) role open this path? Shared paths → any authenticated role. */
export function canAccessPanel(role: string, pathname: string): boolean {
  const prefix = panelPrefixForPath(pathname);
  if (!prefix) return true; // shared path (/profile, /wallet, …) or unknown prefix
  const c = canonicalRole(role);
  if (FULL_ACCESS_ROLES.includes(c)) return true;
  return (PANEL_ACCESS[prefix] ?? []).includes(c);
}

export interface AccessInput {
  pathname: string;
  session: { role: string; mustChangePassword?: boolean } | null;
}

export type AccessDecision =
  | { type: 'allow' }
  | { type: 'public' }
  | { type: 'login'; loginPath: string; redirectTo: string | null }
  | { type: 'forbidden'; from: string }
  | { type: 'redirect'; to: string; from: string }
  | { type: 'change-password' };

/**
 * Prefixes where an authenticated user with the wrong role is redirected to a
 * friendlier destination instead of the 403 page.
 *
 * `/hotel/*` is the hotel PARTNER portal; a signed-in non-partner (e.g. a
 * customer tapping a stale partner link) belongs on `/hotels`, the customer
 * search/booking page — not on a dead-end 403. Logged-OUT visitors still go
 * through the normal `login` decision first (this only applies when a session
 * exists but the role is wrong).
 */
const REDIRECT_INSTEAD_OF_FORBIDDEN: Record<string, string> = {
  '/hotel': '/hotels',
};

/**
 * Evaluate one request/navigation against the guard order.
 * Pure function — unit-tested in tests/panel-access.test.ts and shared by
 * src/middleware.ts (Edge) and the client guards.
 */
export function evaluateAccess(input: AccessInput): AccessDecision {
  const { pathname, session } = input;

  if (!requiresAuth(pathname)) return { type: 'public' };

  if (!session) {
    return {
      type: 'login',
      loginPath: getLoginPathForRoute(pathname),
      redirectTo: pathname !== '/' && pathname !== CHANGE_PASSWORD_PATH ? pathname : null,
    };
  }

  // must_change_password gate (flag is only ever set for admin-family accounts)
  if (session.mustChangePassword === true && pathname !== CHANGE_PASSWORD_PATH) {
    return { type: 'change-password' };
  }

  // Authenticated: enforce panel role. On the change-password path itself we
  // allow any flagged session through (a password form grants no data access)
  // — this also keeps the gate loop-free for non-admin roles.
  if (pathname !== CHANGE_PASSWORD_PATH && !canAccessPanel(session.role, pathname)) {
    const friendly = redirectInsteadOfForbidden(pathname);
    if (friendly) return { type: 'redirect', to: friendly, from: pathname };
    return { type: 'forbidden', from: pathname };
  }

  return { type: 'allow' };
}

/**
 * Friendly destination when an authenticated-but-wrong-role user hits a
 * prefix listed in REDIRECT_INSTEAD_OF_FORBIDDEN, else null (→ 403).
 * Shared by middleware and client guards so both agree.
 */
export function redirectInsteadOfForbidden(pathname: string): string | null {
  for (const [prefix, to] of Object.entries(REDIRECT_INSTEAD_OF_FORBIDDEN)) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) return to;
  }
  return null;
}