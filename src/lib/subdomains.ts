/**
 * @fileOverview EataLyft — Subdomain Routing Configuration
 *
 * Maps role-based subdomains (e.g. admin.eatalyft.cm) to internal Next.js
 * route segments (e.g. /admin). Used by the root middleware to:
 *   1. Rewrite incoming subdomain requests to the matching internal panel
 *   2. Enforce role-based access control via session cookies
 *   3. 301-redirect legacy paths on the apex domain to the new subdomain
 *
 * Edge-runtime safe: no Node.js APIs.
 */

/** Apex domain. Override via NEXT_PUBLIC_APEX_DOMAIN if needed. */
export const APEX_DOMAIN =
  process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm';

/** Configuration for one role-based subdomain. */
export interface SubdomainConfig {
  /** Internal Next.js route segment (no trailing slash) */
  path: string;
  /** Firestore role strings allowed on this panel (any one grants access) */
  roles: readonly string[];
  /** Human-readable label for logging/UX */
  label: string;
  /** Login page path on the apex domain for unauthenticated access to this panel */
  loginPath: string;
  /**
   * Path prefixes (and exact paths) that should be accessible WITHOUT a session
   * on this subdomain. Always includes loginPath automatically.
   * Used to prevent infinite redirect loops on auth pages.
   */
  authPaths?: readonly string[];
}

/**
 * Subdomain → panel mapping.
 *
 * `roles` lists every Firestore `users/{uid}.role` value allowed on this panel.
 * `authPaths` lists every path prefix that must bypass RBAC (login, signup, etc.)
 */
export const SUBDOMAIN_MAP: Record<string, SubdomainConfig> = {
  agency: {
    path: '/agency',
    roles: ['agency', 'agency_manager', 'sub_agent'],
    label: 'Agency',
    loginPath: '/signup/agency/login',
    authPaths: ['/signup/agency'],
  },
  vendor: {
    path: '/vendor',
    roles: ['vendor'],
    label: 'Vendor',
    loginPath: '/vendor/login',
    authPaths: ['/vendor/login', '/vendor/signup'],
  },
  /** restaurant subdomain aliases the vendor panel */
  restaurant: {
    path: '/vendor',
    roles: ['vendor'],
    label: 'Restaurant',
    loginPath: '/vendor/login',
    authPaths: ['/vendor/login', '/vendor/signup'],
  },
  admin: {
    path: '/admin',
    roles: ['admin', 'superAdmin', 'super_admin'],
    label: 'Admin',
    loginPath: '/admin/login',
    authPaths: ['/admin/login', '/admin/dispatch/login', '/admin/dispatch/signup'],
  },
  creators: {
    path: '/creators',
    roles: ['creator', 'influencer'],
    label: 'Creators',
    loginPath: '/creators/login',
    authPaths: ['/creators/login'],
  },
  ledger: {
    path: '/ledger',
    roles: ['accountant'],
    label: 'Ledger',
    loginPath: '/login',
    authPaths: ['/login', '/ledger/account/login'],
  },
  dispatch: {
    path: '/dispatch',
    roles: ['dispatch', 'dispatcher'],
    label: 'Dispatch',
    loginPath: '/login/dispatch',
    authPaths: ['/login/dispatch'],
  },
  /** driver subdomain for the driver panel */
  driver: {
    path: '/driver',
    roles: ['driver', 'agent'],
    label: 'Driver',
    loginPath: '/driver/login',
    authPaths: ['/driver/login', '/driver/signup'],
  },
  /** customer subdomain aliases the main user dashboard */
  customer: {
    path: '/dashboard',
    roles: ['user', 'customer'],
    label: 'Customer',
    loginPath: '/login',
    authPaths: ['/login', '/signup'],
  },
};

/** Returns the correct login page path for a given subdomain panel. */
export function getLoginPathForSubdomain(subdomain: string): string {
  return SUBDOMAIN_MAP[subdomain]?.loginPath ?? '/login';
}

/** Returns true if the role grants access to the given subdomain panel. */
export function isRoleAllowed(subdomain: string, role: string | null | undefined): boolean {
  if (!role) return false;
  const cfg = SUBDOMAIN_MAP[subdomain];
  if (!cfg) return false;
  return cfg.roles.includes(role);
}

/**
 * Returns true when the given pathname is an auth page (login, signup, etc.)
 * for the specified subdomain. These paths must bypass RBAC to prevent
 * infinite redirect loops.
 *
 * Checks:
 *   1. The subdomain's explicit loginPath
 *   2. Every path in authPaths (exact match or prefix match with trailing slash)
 */
export function isAuthPageForSubdomain(subdomain: string, pathname: string): boolean {
  const cfg = SUBDOMAIN_MAP[subdomain];
  if (!cfg) return false;

  const checkPath = (p: string) =>
    pathname === p || pathname.startsWith(p + '/');

  if (checkPath(cfg.loginPath)) return true;

  for (const ap of cfg.authPaths ?? []) {
    if (checkPath(ap)) return true;
  }

  return false;
}

/**
 * Validate a `?next=` redirect parameter to prevent open-redirect attacks.
 *
 * Only accepts:
 *   - Relative paths starting with `/` that do NOT start with `//` (protocol-relative)
 *   - Absolute URLs whose hostname ends with the app's apex domain
 *
 * Returns the sanitised path/URL string, or null if rejected.
 */
export function sanitizeNextParam(
  next: string | null | undefined,
  apexDomain: string = APEX_DOMAIN
): string | null {
  if (!next) return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return null;
  }

  // Relative path (safe): must start with single `/` and not `//`
  if (decoded.startsWith('/') && !decoded.startsWith('//')) {
    return decoded;
  }

  // Absolute URL: only allow our own domain and subdomains
  try {
    const url = new URL(decoded);
    const hostname = url.hostname.toLowerCase();
    if (
      hostname === apexDomain ||
      hostname === `www.${apexDomain}` ||
      hostname.endsWith(`.${apexDomain}`)
    ) {
      return decoded;
    }
  } catch {
    // Not a valid URL — reject
  }

  return null;
}

/** Hosts that resolve to the public apex (users / drivers / agents). */
const APEX_HOSTS = new Set<string>([
  APEX_DOMAIN,
  `www.${APEX_DOMAIN}`,
]);

/** Path prefixes that must NEVER be rewritten on a subdomain. */
const NON_REWRITABLE_PREFIXES = [
  '/api/',
  '/_next/',
  '/static/',
];

/** Exact paths that must NEVER be rewritten on a subdomain. */
const NON_REWRITABLE_EXACT = new Set<string>([
  '/favicon.ico',
  '/robots.txt',
  '/sitemap.xml',
  '/manifest.webmanifest',
  '/manifest.json',
]);

/**
 * Auth-related paths kept on the apex (eatalyft.cm). When a user hits one of
 * these on a subdomain, redirect to the apex equivalent.
 */
export const APEX_ONLY_PATHS = [
  '/login',
  '/signup',
  '/forgot-password',
  '/verify-email',
  '/verify',
  '/unauthorized',
];

/**
 * Strip the port and lowercase a host header value.
 * Handles IPv6 brackets defensively even though we don't expect them.
 */
function normalizeHost(host: string | null): string {
  if (!host) return '';
  if (host.startsWith('[')) {
    const end = host.indexOf(']');
    return end === -1 ? host.toLowerCase() : host.slice(0, end + 1).toLowerCase();
  }
  const colon = host.indexOf(':');
  return (colon === -1 ? host : host.slice(0, colon)).toLowerCase();
}

/**
 * Extract the active subdomain (e.g. "admin") from the request host.
 *
 * Returns null when:
 *   - On the apex (eatalyft.cm / www.eatalyft.cm)
 *   - On localhost / IP / preview hosts (dev environments)
 *   - On an unknown subdomain not present in SUBDOMAIN_MAP
 *
 * Dev escape hatch:
 *   Pass `?_subdomain=admin` to simulate a subdomain on localhost.
 */
export function getSubdomain(host: string | null): string | null {
  const h = normalizeHost(host);
  if (!h) return null;

  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    /^\d+\.\d+\.\d+\.\d+$/.test(h) ||
    h.startsWith('[')
  ) {
    return null;
  }

  if (
    h.endsWith('.replit.dev') ||
    h.endsWith('.repl.co') ||
    h.endsWith('.replit.app') ||
    h.endsWith('.vercel.app')
  ) {
    return null;
  }

  if (APEX_HOSTS.has(h)) return null;

  if (!h.endsWith('.' + APEX_DOMAIN)) return null;

  const sub = h.slice(0, -('.' + APEX_DOMAIN).length);

  if (sub.includes('.')) return null;

  return sub in SUBDOMAIN_MAP ? sub : null;
}

/**
 * Resolve the dev-mode simulated subdomain from a query param.
 * Only honored when the actual host is localhost/preview.
 */
export function getDevSubdomain(host: string | null, sim: string | null): string | null {
  if (!sim) return null;
  const realSub = getSubdomain(host);
  if (realSub) return realSub;
  return sim in SUBDOMAIN_MAP ? sim : null;
}

/**
 * Decide whether a path should be rewritten on a subdomain.
 * Skips API, static assets, and auth pages that live on the apex.
 */
export function isRewritablePath(pathname: string): boolean {
  if (NON_REWRITABLE_EXACT.has(pathname)) return false;
  if (NON_REWRITABLE_PREFIXES.some(p => pathname.startsWith(p))) return false;
  if (APEX_ONLY_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'))) return false;
  return true;
}

/**
 * Compute the internal rewrite target for a subdomain request.
 *
 *   admin.eatalyft.cm/                  → /admin
 *   admin.eatalyft.cm/dashboard         → /admin/dashboard
 *   admin.eatalyft.cm/admin/dashboard   → null (already prefixed; pass through)
 *
 * Returns null when no rewrite is needed (path passes through unchanged).
 */
export function rewriteForSubdomain(subdomain: string, pathname: string): string | null {
  const cfg = SUBDOMAIN_MAP[subdomain];
  if (!cfg) return null;
  if (!isRewritablePath(pathname)) return null;

  if (pathname === cfg.path || pathname.startsWith(cfg.path + '/')) return null;

  if (pathname === '/' || pathname === '') return cfg.path;
  return cfg.path + pathname;
}

/**
 * Reverse map: which subdomain serves a given internal panel path?
 * Used to 301-redirect legacy apex URLs to their new subdomain home.
 *
 *   /admin           → admin.eatalyft.cm/
 *   /admin/dashboard → admin.eatalyft.cm/dashboard
 */
export function legacyApexRedirect(pathname: string): { subdomain: string; cleanPath: string } | null {
  for (const [sub, cfg] of Object.entries(SUBDOMAIN_MAP)) {
    if (pathname === cfg.path) {
      return { subdomain: sub, cleanPath: '/' };
    }
    if (pathname.startsWith(cfg.path + '/')) {
      return { subdomain: sub, cleanPath: pathname.slice(cfg.path.length) };
    }
  }
  return null;
}

/** Build a fully-qualified URL on the given subdomain (production only). */
export function buildSubdomainUrl(subdomain: string, pathname: string, search = ''): string {
  const path = pathname.startsWith('/') ? pathname : '/' + pathname;
  return `https://${subdomain}.${APEX_DOMAIN}${path}${search}`;
}

/** Path prefixes that serve authenticated pages (cache-control no-store). */
export const PROTECTED_PREFIXES = [
  '/admin',
  '/driver',
  '/agent',
  '/vendor',
  '/dispatch',
  '/agency',
  '/station',
  '/hotel',
  '/handyman',
  '/nanny',
  '/creators',
  '/dashboard',
  '/profile',
  '/ledger',
];

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
  );
}
