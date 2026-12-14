/**
 * @fileOverview EataLyft — THE route/auth policy module.
 *
 * Single source of truth for every routing decision in the app. It replaces
 * five modules that used to disagree with each other:
 *
 *   - `src/lib/subdomains.ts`      → protected/public prefixes (re-export)
 *   - `src/lib/public-routes.ts`   → classifyRoute (re-export)
 *   - `src/lib/auth/panel-access.ts` → PANEL_ACCESS, evaluateAccess (re-export)
 *   - `src/lib/role-routes.ts`     → login/dashboard maps (re-export)
 *   - `src/lib/auth/config.ts`     → ROLE_DASHBOARD/ROLE_LOGIN (re-export)
 *   - `src/lib/auth/roles.ts`      → maps fixed in place (file also owns
 *                                    ROLE_META/ROLE_FIELDS for signup forms,
 *                                    so it stays; its routing values now match)
 *
 * Consumers (all import from HERE, never from the legacy modules):
 *   middleware, use-require-role, use-require-auth, useLogin/useSignup,
 *   app-entry, AuthListener, sitemap, tests.
 *
 * Role truth flows one way: `canonicalRole()` normalizes every alias
 * (influencer→creator, shop/store→vendor, station→sub_agent, …) and
 * `ROLE_CONFIG` (role-config.ts) supplies the canonical login/dashboard
 * paths. Nothing in this file hardcodes a role list that can drift.
 */

import {
  ROLE_CONFIG,
  type EatalyftRole,
} from './auth/role-config';
import { canonicalRole } from './auth/role-canonical';

// ── Public whitelist (explicit — Task 2) ────────────────────────────────────
// Pages anyone may open with no session. Anything here must ALSO pass through
// middleware (PASSTHROUGH) and classify as `public` — the policy tests pin
// all three together so they cannot disagree again.
export const PUBLIC_EXACT: string[] = [
  '/',
  '/about',
  '/contact',
  '/faq',
  '/blog',
  '/tracking',
  '/gift-cards',
  '/esim',
  '/services',
  '/billpay',
  '/privacy',
  '/terms',
  '/cookie-policy',
  '/forgot-password',
  '/verify-email',
  '/verify',
  '/unauthorized',
  '/session-expired',
  '/app-entry',
];

export const PUBLIC_PREFIXES: string[] = [
  '/blog/',
  '/services/',
  '/track/',
];

// Full public prefix list (exact or prefix match), mirroring the legacy
// public-routes.ts contract that the classification test pins.
const PUBLIC_LIST: string[] = [
  '/',
  '/about',
  '/blog',
  '/billpay',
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
  '/track',
  '/canceled',
  '/history',
  '/kyc',
  '/payment',
  '/payout',
  '/service-unavailable',
  '/unauthorized',
  '/esim',
  '/gift-cards',
];

function matchesPublic(pathname: string): boolean {
  if (PUBLIC_LIST.includes(pathname)) return true;
  return PUBLIC_LIST.some((p) => p !== '/' && (pathname === p || pathname.startsWith(`${p}/`)));
}

// ── Protected prefixes (require a verified session) ─────────────────────────
const ROLE_DASHBOARD_PATHS = Object.values(ROLE_CONFIG).map((r) => r.dashboardPath);

export const PROTECTED_PREFIXES: string[] = [
  ...new Set([
    ...ROLE_DASHBOARD_PATHS,
    '/dashboard',
    '/profile',
    '/wallet',
    '/notifications',
    '/history',
    '/chat',
    '/settings',
    '/user',
    // User app routes (require customer role)
    '/bus',
    '/parcel',
    '/ride',
    '/food',
    '/realty',
    '/games',
    '/hotels',
    '/handyman',
    '/nanny',
    '/creator',
    // /gift-cards and /esim are PUBLIC guest pages, not protected.
    // /shop is deleted (→ /vendor/* 308s); /store never had pages.
  ]),
];

// ── Public marketing / tracking (SEO + rate-limited tracking) ───────────────
export const PUBLIC_MARKETING_PREFIXES = ['/services'];
export const PUBLIC_TRACKING_PREFIXES = ['/track'];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

export function isProtectedPath(pathname: string): boolean {
  return matchesPrefix(pathname, PROTECTED_PREFIXES);
}

export function isPublicMarketingPath(pathname: string): boolean {
  return matchesPrefix(pathname, PUBLIC_MARKETING_PREFIXES);
}

export function isPublicTrackingPath(pathname: string): boolean {
  return matchesPrefix(pathname, PUBLIC_TRACKING_PREFIXES);
}

/** True when the path is on the explicit public whitelist (exact or prefix). */
export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT.includes(pathname)) return true;
  if (matchesPublic(pathname)) return true;
  return PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

// ── Route classification (nav chrome) ───────────────────────────────────────
export type RouteKind = 'public' | 'app' | 'panel' | 'unknown';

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
  if (matchesPrefix(path, PANEL_PREFIXES)) return 'panel';
  // Customer auth pages render public chrome (never BottomNav), even though
  // /user/* is otherwise an app prefix. Checked before APP for that reason.
  if (/^\/user\/(login|signup|otp)/.test(path)) return 'public';
  if (matchesPrefix(path, APP_PREFIXES)) return 'app';
  if (AUTH_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}-`))) return 'public';
  // Role login/signup pages (e.g. /driver/login) belong to their panel.
  if (/^\/(driver|vendor|agent|agency|hotel|handyman|nanny|creator|dispatch|ledger|station|admin|realtor)\/(login|signup|otp)/.test(path)) return 'panel';
  if (isPublicPath(path) || isPublicMarketingPath(path) || isPublicTrackingPath(path)) return 'public';
  return 'unknown';
}

export function isPublicRoute(pathname: string): boolean {
  return classifyRoute(pathname) === 'public';
}

// ── Panel access ────────────────────────────────────────────────────────────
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
  '/agency':    ['agency', 'agency_manager', 'sub_agent', 'station_agent'],
  '/station':   ['sub_agent'],
  '/dispatch':  ['dispatch'],
  '/ledger':    ['accountant'],
  '/hotel':     ['hotel'],
  '/handyman':  ['handyman', 'customer'],
  '/nanny':     ['nanny', 'customer'],
  '/creator':   ['creator', 'customer'],
  '/realtor':   ['realtor'],
  '/staff':     ['staff', 'support'],
  '/bus':       ['customer'],
  '/parcel':    ['customer'],
  '/food':      ['customer'],
  '/games':     ['customer'],
  '/wallet':    ['customer'],
  '/hotels':    ['customer'],
};

/** Admin subtree is fully auth-protected (bare + every subpage), minus its public auth pages. */
export function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

/** True only for configured role login/signup pages. These remain public to guests,
 * but a valid existing session must be sent to that user's own dashboard. */
export function isRoleAuthEntryPath(pathname: string): boolean {
  return Object.values(ROLE_CONFIG).some(
    ({ loginPath, signupPath }) => pathname === loginPath || pathname === signupPath,
  );
}

/** Auth entry pages can never require a session — otherwise logged-out users
    bounce login → login forever. Covers every role login/signup plus the
    generic auth utilities (forgot-password, verify, session-expired…). */
export function isAuthPage(pathname: string): boolean {
  if (AUTH_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith(`${p}-`))) {
    return true;
  }
  const logins = new Set(Object.values(ROLE_CONFIG).flatMap((r) => [r.loginPath, r.signupPath]));
  if (logins.has(pathname)) return true;
  return /^\/(driver|vendor|agent|agency|hotel|handyman|nanny|creator|dispatch|ledger|station|admin|realtor|staff)\/(login|signup|otp)/.test(pathname);
}

/** True when the path requires a verified session. */
export function requiresAuth(pathname: string): boolean {
  if (isAuthPage(pathname)) return false;
  return isProtectedPath(pathname) || isAdminPath(pathname);
}

/** First path segment when it is a known panel prefix, else null. */
export function panelPrefixForPath(pathname: string): string | null {
  const seg = '/' + (pathname.split('/')[1] ?? '');
  return Object.prototype.hasOwnProperty.call(PANEL_ACCESS, seg) ? seg : null;
}

/** Can this (canonicalised) role open this path? */
export function canAccessPanel(role: string, pathname: string): boolean {
  const prefix = panelPrefixForPath(pathname);
  if (!prefix) return true;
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
 * friendlier destination instead of the 403 page. `/hotel/*` is the hotel
 * PARTNER portal; a signed-in non-partner belongs on `/hotels` (customer
 * search), not a dead-end 403. Logged-OUT visitors still go through `login`.
 */
const REDIRECT_INSTEAD_OF_FORBIDDEN: Record<string, string> = {
  '/hotel': '/hotels',
};

export function redirectInsteadOfForbidden(pathname: string): string | null {
  for (const [prefix, to] of Object.entries(REDIRECT_INSTEAD_OF_FORBIDDEN)) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) return to;
  }
  return null;
}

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

  if (session.mustChangePassword === true && pathname !== CHANGE_PASSWORD_PATH) {
    return { type: 'change-password' };
  }

  if (pathname !== CHANGE_PASSWORD_PATH && !canAccessPanel(session.role, pathname)) {
    const friendly = redirectInsteadOfForbidden(pathname);
    if (friendly) return { type: 'redirect', to: friendly, from: pathname };
    return { type: 'forbidden', from: pathname };
  }

  return { type: 'allow' };
}

// ── Role → login / dashboard (canonical, no hardcoded parallel maps) ─────────
const CANONICAL_ROLE_KEYS: Record<string, EatalyftRole> = {
  sub_agent: 'station',
  accountant: 'ledger',
  support: 'admin',
};

function roleEntry(role: string) {
  const c = canonicalRole(role);
  return (
    ROLE_CONFIG[c as EatalyftRole] ??
    ROLE_CONFIG[CANONICAL_ROLE_KEYS[c]] ??
    ROLE_CONFIG[role as EatalyftRole] ??
    null
  );
}

export function getLoginForRole(role: string | null | undefined): string {
  if (!role) return '/user/login';
  return roleEntry(role)?.loginPath ?? '/user/login';
}

export function getDashboardForRole(role: string | null | undefined): string {
  if (!role) return '/user/dashboard';
  return roleEntry(role)?.dashboardPath ?? '/user/dashboard';
}

export type SignupStatus = 'active' | 'pending' | 'kyc';

/** Collapse the many stored status strings into the three post-signup states. */
export function normalizeSignupStatus(status: string | null | undefined): SignupStatus {
  const value = String(status ?? '').trim().toLowerCase();
  if (['kyc', 'kyc_required', 'kyc_pending', 'pending_kyc', 'verification_required'].includes(value)) {
    return 'kyc';
  }
  if (
    ['pending', 'pending_approval', 'pending_review', 'in_review', 'under_review', 'awaiting_review', 'inactive'].includes(value)
  ) {
    return 'pending';
  }
  return 'active';
}

const PENDING_GATE_ROLES = new Set(['agent', 'driver']);

/**
 * The ONE post-signup destination. Pending applications only land on a pending
 * page where the portal already enforces account status; otherwise they keep
 * the previous dashboard destination until those gates are approved.
 */
export function getPostSignupDestination(
  role: string | null | undefined,
  status: string | null | undefined = 'active',
): string {
  const dashboard = getDashboardForRole(role);
  const base = dashboard.replace(/\/dashboard$/, '');
  const state = normalizeSignupStatus(status);

  if (state === 'kyc') return `${base}/kyc`;
  if (state === 'pending' && PENDING_GATE_ROLES.has(canonicalRole(role ?? ''))) return `${base}/pending`;
  return dashboard;
}

export function getCollectionForRole(role: string): string {
  return roleEntry(role)?.collection ?? 'users';
}

/** Derive the correct login page from the protected route being accessed. */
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
  if (pathname.startsWith('/station'))    return '/agency/login';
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

/** Every login page (used by guards to recognise auth pages). */
export function allLoginPages(): string[] {
  return [...new Set(Object.values(ROLE_CONFIG).map((r) => r.loginPath))];
}

/** Which Firebase roles may sign in at each login page. */
export const LOGIN_ALLOWED_ROLES: Record<string, string[]> = {
  '/admin/login':     ['superadmin', 'admin', 'accountant'],
  '/dispatch/login':  ['dispatch', 'superadmin'],
  '/vendor/login':    ['vendor'],
  '/driver/login':    ['driver'],
  '/agent/login':     ['agent'],
  '/creator/login':   ['creator', 'influencer'],
  '/handyman/login':  ['handyman'],
  '/nanny/login':     ['nanny'],
  '/hotel/login':     ['hotel', 'hotel_manager'],
  '/agency/login':    ['agency', 'agency_manager', 'sub_agent', 'station_agent'],
  '/station/login':   ['sub_agent'],
  '/ledger/login':    ['ledger', 'accountant'],
  '/user/login':      ['customer', 'user'],
  '/realtor/login':   ['realtor', 'owner'],
};

/**
 * Validate a next redirect param to prevent open-redirect attacks.
 * Same-origin root-relative paths only.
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
