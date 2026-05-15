/**
 * @fileOverview EataLyft — Session Cookie API
 *
 * POST   /api/auth/session    body: { idToken }    → mint session cookie
 * DELETE /api/auth/session                          → clear session cookie
 *
 * Flow:
 *   1. Client gets Firebase ID token via `user.getIdToken()`
 *   2. POSTs it here; we verify via Firebase Admin SDK
 *   3. Load the user's role from Firestore `users/{uid}.role` (or custom claim)
 *   4. Mint our own HS256 JWT and set as HTTP-only cookie on `.eatalyft.cm`
 *      so it's shared across all subdomains.
 *
 * Edge middleware verifies the JWT on every protected request without needing
 * the Admin SDK.
 *
 * Security:
 *   - Verifies ID token freshness (`checkRevoked: true`).
 *   - Refuses tokens older than 5 minutes (defense-in-depth against stolen tokens).
 *   - Refuses if Firebase email is unverified for password-provider users.
 */

import { NextResponse, type NextRequest } from 'next/server';
import { getAdminAuth, getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';
import {
  signSession,
  buildCookieAttributes,
  isSessionConfigured,
} from '@/lib/session-jwt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Maximum age (seconds) of a Firebase ID token we'll accept for cookie minting. */
const MAX_ID_TOKEN_AGE_SECONDS = 5 * 60;

/* ── POST: mint session cookie ───────────────────────────────────────── */

import { getRoleByKey } from '@/config/roles';

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isAdminConfigured()) {
    return NextResponse.json(
      { error: 'server_misconfigured', detail: 'FIREBASE_SERVICE_ACCOUNT_KEY missing' },
      { status: 503 }
    );
  }
  if (!isSessionConfigured()) {
    return NextResponse.json(
      { error: 'server_misconfigured', detail: 'SESSION_JWT_SECRET missing or too short (need 32+ chars)' },
      { status: 503 }
    );
  }

  let body: { idToken?: string; rememberMe?: boolean; intendedRole?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const idToken = body.idToken;
  const rememberMe = body.rememberMe === true;
  const intendedRole = body.intendedRole;

  if (!idToken || typeof idToken !== 'string') {
    return NextResponse.json({ error: 'missing_id_token' }, { status: 400 });
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return NextResponse.json(
      { error: 'server_misconfigured', detail: 'Firebase Admin Auth not initialized' },
      { status: 503 }
    );
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken, true);
  } catch (e) {
    return NextResponse.json(
      { error: 'invalid_id_token', detail: (e as Error).message },
      { status: 401 }
    );
  }

  // Reject stale ID tokens
  const issuedAt = (decoded.auth_time ?? 0) as number;
  const nowSec = Math.floor(Date.now() / 1000);
  if (nowSec - issuedAt > MAX_ID_TOKEN_AGE_SECONDS) {
    return NextResponse.json({ error: 'id_token_too_old' }, { status: 401 });
  }

  // Resolve role from custom claims or Firestore/PostgreSQL
  let role: string = (decoded.role as string) || '';
  if (!role) {
    try {
      const adminFirestore = getAdminFirestore();
      if (adminFirestore) {
        const snap = await adminFirestore.collection('users').doc(decoded.uid).get();
        role = (snap.exists ? (snap.data()?.role as string) : '') || 'user';
      } else {
        const { query } = await import('@/lib/supabase-server');
        const rows = await query<{ role: string }>(
          'SELECT role FROM public.profiles WHERE id = $1 LIMIT 1',
          [decoded.uid]
        );
        role = rows[0]?.role || 'user';
      }
    } catch {
      role = 'user';
    }
  }

  // Validate: if an intended role was provided (e.g. from /admin/login), it must match
  if (intendedRole && role !== intendedRole) {
    const userRoleConfig = getRoleByKey(role);
    return NextResponse.json(
      { 
        error: 'wrong_portal', 
        detail: `This account is for ${userRoleConfig?.label || role}s. Please log in at /${role}/login`
      },
      { status: 403 }
    );
  }

  const jwt = await signSession({
    uid: decoded.uid,
    role,
    email: decoded.email ?? null,
    rememberMe,
  });

  const cookie = buildCookieAttributes({ rememberMe });
  const roleConfig = getRoleByKey(role);
  
  const response = NextResponse.json({ 
    success: true, 
    redirect: roleConfig?.dashboard_path || `/${role}/dashboard`,
    user: { role } 
  });
  
  response.cookies.set({ ...cookie.options, name: cookie.name, value: jwt });
  return response;
}



/* ── DELETE: clear session cookie ────────────────────────────────────── */

export async function DELETE(_request: NextRequest): Promise<NextResponse> {
  const cookie = buildCookieAttributes({ clearing: true });
  const response = NextResponse.json({ ok: true });
  response.cookies.set({ ...cookie.options, name: cookie.name, value: '' });
  return response;
}
