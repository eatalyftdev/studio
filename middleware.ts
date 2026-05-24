import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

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
  '/auth/confirm','/auth/reset-password',
  '/admin/magic-link','/admin/setup',
]);

// Always-public path prefixes (no auth check at all)
const ALWAYS_PUBLIC_PREFIXES = [
  '/_next/','/_vercel/','/static/','/api/','/favicon','/robots',
  '/sitemap','/manifest','/sw.js','/icons/','/images/','/og/',
];

// Always-public exact/prefix routes (marketing pages)
const ALWAYS_PUBLIC_ROUTES = ['/','/about','/contact','/faq','/blog',
  '/food','/bus','/rides','/parcels','/terms','/privacy','/cookie'];

/** Copy cookies from one response onto another (used when redirecting). */
function copyCookies(from: NextResponse, to: NextResponse): void {
  from.cookies.getAll().forEach(({ name, value }) => {
    to.cookies.set(name, value);
  });
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Always-public prefixes — skip auth entirely
  if (ALWAYS_PUBLIC_PREFIXES.some(p => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // 2. Marketing pages — skip auth entirely
  if (ALWAYS_PUBLIC_ROUTES.some(r => pathname === r || pathname.startsWith(r + '/'))) {
    return NextResponse.next();
  }

  // 3. Subdomain → apex redirect (production only)
  const host       = request.headers.get('host') || '';
  const apexDomain = process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm';
  if (!host.startsWith('www.') && host !== apexDomain && host.endsWith(`.${apexDomain}`)) {
    const sub = host.split('.')[0];
    if (sub) {
      return NextResponse.redirect(
        new URL(`https://${apexDomain}/${sub}${pathname}`, request.url), 301
      );
    }
  }

  // ── Build the SSR Supabase client that refreshes the session cookie ──────────
  // IMPORTANT: supabaseResponse must be returned for pass-throughs so the
  // refreshed session cookie is written back to the browser.
  let supabaseResponse = NextResponse.next({ request });

  const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL  || '';
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  // If Supabase is not configured, allow all public routes and login pages through
  // Protected routes without Supabase will redirect to the portal login page
  if (!supabaseUrl || !supabaseAnon) {
    const match = PROTECTED.find(({ prefix }) => pathname.startsWith(prefix));
    if (match) {
      const sub = pathname.slice(match.prefix.length);
      if (sub === '/login' || sub === '/register' || sub === '/signup' || sub === '' ||
          sub.startsWith('/signup/')) return supabaseResponse;
      const loginUrl = new URL(`${match.prefix}/login`, request.url);
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }
    return supabaseResponse;
  }

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnon,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANT: Do NOT insert any logic between createServerClient and getUser().
  // Any early return before getUser() breaks token refresh.
  const { data: { user } } = await supabase.auth.getUser();

  // Fetch authoritative profile row (role + status) when user exists.
  // We query profiles rather than reading JWT user_metadata so that
  // admin-assigned role changes and suspension take effect immediately.
  let profile: { role: string; status: string; must_change_password: boolean } | null = null;
  if (user) {
    const { data } = await supabase
      .from('profiles')
      .select('role, status, must_change_password')
      .eq('id', user.id)
      .single();
    profile = data ?? null;
  }

  const role         = profile?.role ?? null;
  const status       = profile?.status ?? null;
  const mustChangePw = profile?.must_change_password ?? false;

  // Helper: redirect while preserving the refreshed session cookies
  function redirect(url: string, statusCode = 302): NextResponse {
    const res = NextResponse.redirect(new URL(url, request.url), statusCode);
    copyCookies(supabaseResponse, res);
    return res;
  }

  // 4. /auth/pending is always passable
  if (pathname === '/auth/pending') return supabaseResponse;

  // 5. Public auth pages — allow unauthenticated; redirect authenticated → their dashboard
  if (PUBLIC_AUTH.has(pathname)) {
    if (user && role) {
      return redirect(ROLE_DASHBOARD[role] ?? '/user/dashboard');
    }
    return supabaseResponse;
  }

  // 6. /admin/change-password — requires session
  if (pathname === '/admin/change-password') {
    if (!user) return redirect('/admin/login');
    return supabaseResponse;
  }

  // 7. /dashboard bare → role dashboard
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    if (!user || !role) return redirect('/user/login');
    return redirect(ROLE_DASHBOARD[role] ?? '/user/dashboard');
  }

  // 8. Protected prefix matching
  const match = PROTECTED.find(({ prefix }) => pathname.startsWith(prefix));
  if (match) {
    // Login / register / signup sub-paths within a prefix are always public
    const sub = pathname.slice(match.prefix.length);
    if (sub === '/login' || sub === '/register' || sub === '/signup' || sub === '' ||
        sub.startsWith('/signup/')) return supabaseResponse;

    // No session → send to the portal's login page
    if (!user || !role) {
      const loginUrl = new URL(`${match.prefix}/login`, request.url);
      loginUrl.searchParams.set('next', pathname);
      const res = NextResponse.redirect(loginUrl);
      copyCookies(supabaseResponse, res);
      return res;
    }

    // must_change_password gate
    if (mustChangePw) return redirect('/admin/change-password');

    // Suspended account gate
    if (status === 'suspended') {
      const res = redirect('/auth/login?error=suspended');
      // Clear the session cookie so the user is fully signed out
      const ref = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').match(/https:\/\/([^.]+)\./)?.[1] ?? '';
      res.cookies.delete(`sb-${ref}-auth-token`);
      return res;
    }

    // Pending approval gate (non-admin roles)
    if (status === 'pending' && !['admin','superadmin'].includes(role)) {
      return redirect('/auth/pending');
    }

    // Wrong-role access → redirect to own dashboard
    if (!match.roles.includes(role)) {
      return redirect(ROLE_DASHBOARD[role] ?? '/user/dashboard');
    }
  }

  // IMPORTANT: always return supabaseResponse for pass-throughs — it carries
  // the refreshed session cookie that keeps the user logged in.
  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml|manifest\\.json|sw\\.js|icons|images).*)',
  ],
};
