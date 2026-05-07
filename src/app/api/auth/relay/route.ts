/**
 * GET /api/auth/relay
 *
 * OAuth relay route. After login, reads the user's role from the session JWT
 * and redirects them to the correct subdomain dashboard (production) or the
 * correct path-based panel (development / Replit).
 *
 * Compatible with both old and new OAuth callback paths.
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { APEX_DOMAIN, SUBDOMAIN_MAP, buildSubdomainUrl } from '@/lib/subdomains';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

/** Map Firestore role → subdomain key */
const ROLE_TO_SUBDOMAIN: Record<string, string> = {
  admin:         'admin',
  superAdmin:    'admin',
  super_admin:   'admin',
  vendor:        'vendor',
  driver:        'driver',
  agent:         'driver',
  dispatch:      'dispatch',
  dispatcher:    'dispatch',
  agency:        'agency',
  agency_manager:'agency',
  sub_agent:     'agency',
  accountant:    'ledger',
  creator:       'creators',
  influencer:    'creators',
  user:          null as any,
};

/** Fallback path-based panels for Replit / dev environments. */
const ROLE_TO_PATH: Record<string, string> = {
  admin:         '/admin/dashboard',
  superAdmin:    '/admin/dashboard',
  super_admin:   '/admin/dashboard',
  vendor:        '/vendor/dashboard',
  driver:        '/driver/dashboard',
  agent:         '/driver/dashboard',
  dispatch:      '/dispatch/dashboard',
  dispatcher:    '/dispatch/dashboard',
  agency:        '/agency/dashboard',
  agency_manager:'/agency/dashboard',
  sub_agent:     '/agency/dashboard',
  accountant:    '/ledger',
  creator:       '/creators/dashboard',
  influencer:    '/creators/dashboard',
  user:          '/dashboard',
};

export async function GET(request: NextRequest): Promise<NextResponse> {
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  const claims = await verifySession(cookie);
  const isProd = process.env.NODE_ENV === 'production';

  if (!claims) {
    // Not authenticated — bounce to main login
    const loginUrl = isProd
      ? new URL(`https://${APEX_DOMAIN}/login`)
      : new URL('/login', request.nextUrl.origin);
    return NextResponse.redirect(loginUrl, 307);
  }

  const { role } = claims;
  const subdomain = ROLE_TO_SUBDOMAIN[role];

  if (isProd && subdomain && SUBDOMAIN_MAP[subdomain]) {
    // Redirect to the correct subdomain dashboard
    const url = buildSubdomainUrl(subdomain, '/dashboard');
    return NextResponse.redirect(new URL(url), 307);
  }

  // Dev / Replit: redirect to path-based panel
  const path = ROLE_TO_PATH[role] ?? '/dashboard';
  const devUrl = new URL(path, request.nextUrl.origin);
  return NextResponse.redirect(devUrl, 307);
}
