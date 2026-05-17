/**
 * @fileOverview EataLyft — Session Cookie API
 *
 * POST   /api/auth/session    body: { idToken }    → mint session cookie
 * DELETE /api/auth/session                          → clear session cookie
 *
 * Supports two token types detected by peeking the JWT header algorithm:
 *
 *   ES256 → Supabase access token  (e.g. from supabase.auth.signInWithPassword)
 *           Verified via supabase.auth.getUser(), profile loaded from `profiles` table.
 *
 *   RS256 → Firebase ID token (e.g. from user.getIdToken())
 *           Verified via Firebase Admin SDK verifyIdToken().
 *           Role loaded from Firestore `users` collection (legacy) or Supabase `profiles`.
 *
 * In both cases a single HS256 session JWT is minted and stored as an HTTP-only
 * cookie shared across all *.eatalyft.cm subdomains.
 */

import { NextResponse, type NextRequest } from 'next/server';
import { getAdminAuth, getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';
import {
  signSession,
  buildCookieAttributes,
  isSessionConfigured,
} from '@/lib/session-jwt';
import { getRoleByKey } from '@/config/roles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Maximum age (seconds) of a Firebase ID token we'll accept. */
const MAX_ID_TOKEN_AGE_SECONDS = 5 * 60;

/* ── Helpers ─────────────────────────────────────────────────────────────── */

/** Decode a JWT header without verifying the signature. */
function decodeJwtHeader(token: string): Record<string, string> {
  try {
    const header = token.split('.')[0];
    const padded = header + '=='.slice((header.length % 4) || 4);
    return JSON.parse(Buffer.from(padded, 'base64url').toString('utf8'));
  } catch {
    return {};
  }
}

/* ── POST: mint session cookie ───────────────────────────────────────────── */

export async function POST(request: NextRequest): Promise<NextResponse> {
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

  const header = decodeJwtHeader(idToken);
  const alg = header.alg ?? '';

  let uid = '';
  let email: string | null = null;
  let role = '';
  let mustChangePassword = false;

  /* ── Branch A: Supabase token (ES256) ──────────────────────────────────── */
  if (alg === 'ES256' || alg === 'HS256') {
    const { getSupabaseAdmin } = await import('@/lib/supabase-server');
    const sbAdmin = getSupabaseAdmin();

    if (!sbAdmin) {
      return NextResponse.json(
        { error: 'server_misconfigured', detail: 'Supabase is not configured' },
        { status: 503 }
      );
    }

    const { data: userData, error: userErr } = await sbAdmin.auth.getUser(idToken);
    if (userErr || !userData?.user) {
      return NextResponse.json(
        { error: 'invalid_id_token', detail: userErr?.message ?? 'Supabase token verification failed' },
        { status: 401 }
      );
    }

    uid   = userData.user.id;
    email = userData.user.email ?? null;

    // Load role + mustChangePassword from Supabase profiles table
    const { data: profile } = await sbAdmin
      .from('profiles')
      .select('role, must_change_password')
      .eq('id', uid)
      .single();

    if (profile) {
      role               = (profile.role as string) || 'user';
      mustChangePassword = Boolean(profile.must_change_password);
    } else {
      role = 'user';
    }
  }

  /* ── Branch B: Firebase ID token (RS256) ───────────────────────────────── */
  else if (alg === 'RS256') {
    if (!isAdminConfigured()) {
      return NextResponse.json(
        { error: 'server_misconfigured', detail: 'FIREBASE_SERVICE_ACCOUNT_KEY missing' },
        { status: 503 }
      );
    }

    const adminAuth = getAdminAuth();
    if (!adminAuth) {
      return NextResponse.json(
        { error: 'server_misconfigured', detail: 'Firebase Admin Auth not initialized' },
        { status: 503 }
      );
    }

    let decoded: Awaited<ReturnType<typeof adminAuth.verifyIdToken>>;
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

    uid   = decoded.uid;
    email = decoded.email ?? null;
    role  = (decoded.role as string) || '';

    try {
      const adminFirestore = getAdminFirestore();
      if (adminFirestore) {
        const snap = await adminFirestore.collection('users').doc(uid).get();
        if (snap.exists) {
          const data = snap.data()!;
          if (!role) role = (data.role as string) || 'user';
          mustChangePassword = Boolean(data.must_change_password);
        } else if (!role) {
          role = 'user';
        }
      } else {
        const { getSupabaseAdmin } = await import('@/lib/supabase-server');
        const sbAdmin = getSupabaseAdmin();
        if (sbAdmin) {
          const { data: profile } = await sbAdmin
            .from('profiles')
            .select('role, must_change_password')
            .eq('id', uid)
            .single();
          if (profile) {
            if (!role) role = profile.role || 'user';
            mustChangePassword = Boolean(profile.must_change_password);
          } else if (!role) {
            role = 'user';
          }
        }
      }
    } catch {
      if (!role) role = 'user';
    }
  }

  /* ── Unknown algorithm ─────────────────────────────────────────────────── */
  else {
    return NextResponse.json(
      { error: 'invalid_id_token', detail: `Unsupported token algorithm: ${alg || '(none)'}` },
      { status: 401 }
    );
  }

  /* ── Role validation ───────────────────────────────────────────────────── */
  if (intendedRole && role !== intendedRole) {
    const userRoleConfig = getRoleByKey(role);
    return NextResponse.json(
      {
        error: 'wrong_portal',
        detail: `This account is for ${userRoleConfig?.label || role}s. Please log in at /${role}/login`,
      },
      { status: 403 }
    );
  }

  /* ── Mint session JWT ──────────────────────────────────────────────────── */
  const jwt = await signSession({
    uid,
    role,
    email,
    rememberMe,
    mustChangePassword,
  });

  const cookie = buildCookieAttributes({ rememberMe });
  const roleConfig = getRoleByKey(role);

  const redirectUrl = mustChangePassword
    ? '/admin/change-password'
    : (roleConfig?.dashboard_path || `/${role}/dashboard`);

  const response = NextResponse.json({
    success: true,
    redirect: redirectUrl,
    user: { role, mustChangePassword },
  });

  response.cookies.set({ ...cookie.options, name: cookie.name, value: jwt });
  return response;
}

/* ── DELETE: clear session cookie ────────────────────────────────────────── */

export async function DELETE(_request: NextRequest): Promise<NextResponse> {
  const cookie = buildCookieAttributes({ clearing: true });
  const response = NextResponse.json({ ok: true });
  response.cookies.set({ ...cookie.options, name: cookie.name, value: '' });
  return response;
}
