import { NextResponse, type NextRequest } from 'next/server';

/**
 * EataLyft — Supabase Auth Middleware
 *
 * Reads the Supabase session JWT from the auth cookie (no network call),
 * decodes the payload to get user role, and enforces routing:
 *
 *   1. Static / API assets → pass through
 *   2. Public auth pages   → allow unauthenticated; redirect authenticated → dashboard
 *   3. Protected pages     → require session; enforce role-path matching
 *   4. must_change_password → force /admin/change-password
 *   5. Wrong-role access   → redirect to own dashboard
 */

// ── Role → dashboard ─────────────────────────────────────────
const ROLE_DASHBOARD: Record<string, string> = {
  superadmin:   '/admin/dashboard',
  admin:        '/admin/dashboard',
  accountant:   '/ledger/dashboard',
  dispatch:     '/dispatch/dashboard',
  agency_owner: '/agency/dashboard',
  sub_agent:    '/station/dashboard',
  influencer:   '/creator/dashboard',
  creator:      '/creator/dashboard',
  driver:       '/driver/dashboard',
  agent:        '/agent/dashboard',
  handyman:     '/handyman/dashboard',
  nanny:        '/nanny/dashboard',
  maid:         '/nanny/dashboard',
  hotel:        '/hotel/dashboard',
  vendor:       '/vendor/dashboard',
  customer:     '/user/dashboard',
};

// ── Prefix → allowed roles ────────────────────────────────────
const PROTECTED: Array<{ prefix: string; roles: string[] }> = [
  { prefix: '/admin',    roles: ['admin','superadmin','accountant','dispatch'] },
  { prefix: '/ledger',   roles: ['accountant','superadmin','admin'] },
  { prefix: '/dispatch', roles: ['dispatch','superadmin','admin'] },
  { prefix: '/driver',   roles: ['driver','superadmin','admin'] },
  { prefix: '/agent',    roles: ['agent','superadmin','admin'] },
  { prefix: '/vendor',   roles: ['vendor','superadmin','admin'] },
  { prefix: '/hotel',    roles: ['hotel','superadmin','admin'] },
  { prefix: '/handyman', roles: ['handyman','superadmin','admin'] },
  { prefix: '/nanny',    roles: ['nanny','maid','superadmin','admin'] },
  { prefix: '/agency',   roles: ['agency_owner','sub_agent','superadmin','admin'] },
  { prefix: '/station',  roles: ['sub_agent','agency_owner','superadmin','admin'] },
  { prefix: '/creator',  roles: ['creator','influencer','superadmin','admin'] },
  { prefix: '/user',     roles: ['customer','superadmin','admin'] },
];

// Public auth paths — no session required
const PUBLIC_AUTH = new Set([
  '/admin/login','/driver/login','/agent/login','/vendor/login',
  '/hotel/login','/handyman/login','/nanny/login','/agency/login',
  '/station/login','/creator/login','/ledger/login','/dispatch/login',
  '/user/login','/user/register','/login','/register',
  '/forgot-password','/auth/pending','/auth/callback','/auth/login',
]);

// Always-public path prefixes (no auth check at all)
const ALWAYS_PUBLIC_PREFIXES = [
  '/_next/','/_vercel/','/static/','/api/','/favicon','/robots',
  '/sitemap','/manifest','/sw.js','/icons/','/images/','/og/',
];

// Always-public exact/prefix routes (marketing pages)
const ALWAYS_PUBLIC_ROUTES = ['/','/about','/contact','/faq','/blog',
  '/food','/bus','/hotel','/rides','/parcels','/terms','/privacy','/cookie'];

/** Decode a Supabase JWT payload (base64 only — no crypto, edge-safe). */
function decodeJwt(token: string): Record<string, unknown> | null {
  try {
    const [, b64] = token.split('.');
    const padded  = b64.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(padded));
  } catch { return null; }
}

/** Extract session info from Supabase cookies (single + chunked). */
function getSession(req: NextRequest) {
  const ref     = (process.env.NEXT_PUBLIC_SUPABASE_URL || '')
    .match(/https:\/\/([^.]+)\./)?.[1] ?? '';
  const baseKey = `sb-${ref}-auth-token`;

  let raw = req.cookies.get(baseKey)?.value ?? '';
  if (!raw) {
    const chunks: string[] = [];
    for (let i = 0; i < 10; i++) {
      const c = req.cookies.get(`${baseKey}.${i}`)?.value;
      if (!c) break;
      chunks.push(c);
    }
    raw = chunks.join('');
  }
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as { access_token?: string };
    if (!parsed.access_token) return null;
    const p = decodeJwt(parsed.access_token);
    if (!p) return null;
    if (p.exp && Date.now() / 1000 > (p.exp as number)) return null;

    const meta = (p.user_metadata ?? {}) as Record<string, unknown>;
    return {
      userId:            p.sub as string,
      role:              (meta.role as string) ?? 'customer',
      mustChangePw:      !!(meta.must_change_password),
      status:            (meta.status as string) ?? undefined,
    };
  } catch { return null; }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 1. Always-public prefixes
  if (ALWAYS_PUBLIC_PREFIXES.some(p => pathname.startsWith(p))) return NextResponse.next();

  // 2. Marketing pages
  if (ALWAYS_PUBLIC_ROUTES.some(r => pathname === r || pathname.startsWith(r + '/'))) {
    return NextResponse.next();
  }

  // Subdomain → apex redirect
  const host       = req.headers.get('host') || '';
  const apexDomain = process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm';
  if (!host.startsWith('www.') && host !== apexDomain && host.endsWith(`.${apexDomain}`)) {
    const sub = host.split('.')[0];
    if (sub) return NextResponse.redirect(
      new URL(`https://${apexDomain}/${sub}${pathname}`, req.url), 301
    );
  }

  const session = getSession(req);

  // 3. Public auth pages — allow unauthenticated; redirect authenticated to dashboard
  if (PUBLIC_AUTH.has(pathname)) {
    if (session) {
      const dest = ROLE_DASHBOARD[session.role] ?? '/user/dashboard';
      return NextResponse.redirect(new URL(dest, req.url));
    }
    return NextResponse.next();
  }

  // 4. /auth/pending is always passable
  if (pathname === '/auth/pending') return NextResponse.next();

  // 5. /admin/change-password — requires session
  if (pathname === '/admin/change-password') {
    if (!session) return NextResponse.redirect(new URL('/admin/login', req.url));
    return NextResponse.next();
  }

  // 6. /dashboard bare → role dashboard
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    const dest = session ? ROLE_DASHBOARD[session.role] ?? '/user/dashboard' : '/user/login';
    return NextResponse.redirect(new URL(dest, req.url));
  }

  // 7. Protected prefix matching
  const match = PROTECTED.find(({ prefix }) => pathname.startsWith(prefix));
  if (match) {
    // Skip login/register within any prefix
    const sub = pathname.slice(match.prefix.length);
    if (sub === '/login' || sub === '/register' || sub === '') return NextResponse.next();

    if (!session) {
      const loginUrl = new URL(`${match.prefix}/login`, req.url);
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }

    if (session.mustChangePw) {
      return NextResponse.redirect(new URL('/admin/change-password', req.url));
    }

    if (session.status === 'suspended') {
      const res = NextResponse.redirect(new URL('/auth/login?error=suspended', req.url));
      const ref = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').match(/https:\/\/([^.]+)\./)?.[1] ?? '';
      res.cookies.delete(`sb-${ref}-auth-token`);
      return res;
    }

    if (session.status === 'pending' && !['admin','superadmin'].includes(session.role)) {
      return NextResponse.redirect(new URL('/auth/pending', req.url));
    }

    if (!match.roles.includes(session.role)) {
      const dest = ROLE_DASHBOARD[session.role] ?? '/user/dashboard';
      return NextResponse.redirect(new URL(dest, req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml|manifest\\.json|sw\\.js|icons|images).*)',
  ],
};
