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
/** Map Firestore role → subdomain key (Deprecated in path-based architecture) */
const ROLE_TO_SUBDOMAIN: Record<string, string> = {
  // Subdomains eliminated. All route via apex.
};

/** Central path-based routing manifest. */
const ROLE_TO_PATH: Record<string, string> = {
  admin:         '/admin/dashboard',
  superAdmin:    '/admin/dashboard',
  super_admin:   '/admin/dashboard',
  vendor:        '/vendor/dashboard',
  driver:        '/driver/dashboard',
  agent:         '/agent/dashboard',
  dispatch:      '/dispatch/dashboard',
  dispatcher:    '/dispatch/dashboard',
  agency:        '/agency/dashboard',
  agency_manager:'/agency/dashboard',
  sub_agent:     '/station/dashboard',
  accountant:    '/ledger/dashboard',
  ledger:        '/ledger/dashboard',
  creator:       '/creator/dashboard',
  influencer:    '/creator/dashboard',
  handyman:      '/handyman/dashboard',
  nanny:         '/nanny/dashboard',
  hotel:         '/hotel/dashboard',
  hotel_manager: '/hotel/dashboard',
  station:       '/station/dashboard',
  user:          '/user/dashboard',
};

export async function GET(request: NextRequest): Promise<NextResponse> {
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  const claims = await verifySession(cookie);
  const isProd = process.env.NODE_ENV === 'production';

  if (!claims) {
    // Not authenticated — bounce to role-agnostic user login
    const loginUrl = new URL('/user/login', request.nextUrl.origin);
    return NextResponse.redirect(loginUrl, 307);
  }

  const { role } = claims;
  
  // Dev & Prod: redirect to path-based panel
  const path = ROLE_TO_PATH[role] ?? '/user/dashboard';
  const redirectUrl = new URL(path, request.nextUrl.origin);
  return NextResponse.redirect(redirectUrl, 307);
}

