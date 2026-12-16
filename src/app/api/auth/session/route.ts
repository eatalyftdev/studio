import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { nextSequentialId, prefixForRole } from '@/lib/firebase/counters';
import { canonicalRole, isStaffRole } from '@/lib/auth/role-canonical';
import { resolveSessionRole } from '@/lib/auth/session-claims';
import { createSessionRecord } from '@/lib/auth/session-store';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { triggerWelcomeEmailWithPromo } from '@/lib/email/welcome-trigger';
import {
  signSession,
  buildCookieAttributes,
  isSessionConfigured,
  verifySession,
  SESSION_COOKIE,
} from '@/lib/session-jwt';
import { getRedis } from '@/lib/redis/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/auth/session', 20, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  if (!isSessionConfigured()) {
    console.error('[auth/session] SESSION_JWT_SECRET is missing in environment variables');
    return NextResponse.json(
      {
        error: 'server_misconfigured',
        code: 'SESSION_JWT_SECRET_UNCONFIGURED',
        message: 'Server session secret is not configured. Contact support or set SESSION_JWT_SECRET.',
      },
      { status: 503 },
    );
  }

  let body: { idToken?: string; role?: string; platform?: 'web' | 'mobile'; isNewRegistration?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  if (typeof body.idToken !== 'string' || !body.idToken) {
    return NextResponse.json({ error: 'missing_id_token' }, { status: 400 });
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(body.idToken);
  } catch (err) {
    console.error('[auth/session] verifyIdToken failed:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        error: 'invalid_id_token',
        code: 'INVALID_ID_TOKEN',
        message: 'Your authentication token expired or is invalid. Please sign in again.',
      },
      { status: 401 },
    );
  }

  // Enforce email verification for standard email/password sign-ins (exempt super_admin / admin bootstrap)
  const signInProvider = decoded.firebase?.sign_in_provider;
  const bootstrapEmail = (process.env.ADMIN_BOOTSTRAP_EMAIL || '').trim().toLowerCase();
  const bootstrapUid = (process.env.ADMIN_UID || '').trim();
  const isBootstrapAdmin = Boolean(
    (bootstrapEmail && decoded.email && decoded.email.toLowerCase() === bootstrapEmail) ||
    (bootstrapUid && decoded.uid === bootstrapUid)
  );
  const claimRole = typeof decoded.role === 'string' ? canonicalRole(decoded.role) : '';
  const isPrivilegedRole = isBootstrapAdmin || isStaffRole(claimRole);

  if (signInProvider === 'password' && decoded.email && !decoded.email_verified && !isPrivilegedRole) {
    console.warn('[auth/session] Blocked unverified email login:', decoded.email);
    return NextResponse.json(
      {
        error: 'EMAIL_NOT_VERIFIED',
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Your email address is not verified yet. Please check your inbox for the verification link.',
      },
      { status: 403 },
    );
  }

  const platform = body.platform === 'mobile' ? 'mobile' : 'web';
  const db = getAdminFirestore();

  // Role resolution: Firebase Auth custom claims first, then Firestore.
  // Staff (super_admin/admin/wallet_operator/finance_reviewer) resolve against
  // `admins/{uid}` ONLY — they never receive a `users/{uid}` profile or a
  // personal wallet. Customers resolve against `users/{uid}` + `wallets/{uid}`.
  let resolvedRole = resolveSessionRole({
    claimRole,
    requestedRole: body.role,
    isBootstrapAdmin,
  });
  let memberId = '';
  let isFirstTimeUser = Boolean(body.isNewRegistration);

  // Firestore: resolve role + create/update profile — non-fatal if unavailable
  if (db) {
    try {
      const nowIso = new Date().toISOString();
      const adminRef = db.collection('admins').doc(decoded.uid);
      const adminSnap = await adminRef.get();
      const adminData = adminSnap.exists ? adminSnap.data() || {} : null;
      const adminRole =
        adminData && typeof adminData.role === 'string' ? canonicalRole(adminData.role) : '';
      const staffRoleCandidate = resolveSessionRole({
        claimRole,
        adminRole,
        requestedRole: body.role,
        isBootstrapAdmin,
      });
      const staffRole = isStaffRole(staffRoleCandidate) ? staffRoleCandidate : '';

      if (staffRole) {
        if (adminData && (
          adminData.active === false ||
          ['suspended', 'inactive', 'disabled'].includes(String(adminData.status || '').toLowerCase())
        )) {
          return NextResponse.json({ error: 'account_suspended', code: 'ACCOUNT_SUSPENDED', message: 'Your staff account has been suspended. Please contact EataLyft support.' }, { status: 403 });
        }
        resolvedRole = staffRole;
        isFirstTimeUser = false;
        memberId =
          (typeof adminData?.memberId === 'string' && adminData.memberId) ||
          (await nextSequentialIdSafe(prefixForRole(resolvedRole)));
        await adminRef.set(
          {
            uid: decoded.uid,
            memberId,
            email: decoded.email ?? adminData?.email ?? null,
            role: resolvedRole,
            active: true,
            lastLoginAt: nowIso,
            updatedAt: nowIso,
          },
          { merge: true },
        );
      } else {
        const userRef = db.collection('users').doc(decoded.uid);
        const snap = await userRef.get();
        if (snap.exists) {
          const data = snap.data() || {};
          if (data.status === 'suspended' || data.status === 'banned') {
            return NextResponse.json({ error: 'account_suspended', code: 'ACCOUNT_SUSPENDED', message: 'Your account has been suspended. Please contact EataLyft support.' }, { status: 403 });
          }
          if (typeof data.role === 'string' && data.role && !isStaffRole(data.role)) {
            resolvedRole = canonicalRole(data.role);
          }
          memberId = data.memberId || (await nextSequentialIdSafe(prefixForRole(resolvedRole)));
          await userRef.set(
            {
              memberId,
              lastLoginAt: nowIso,
            },
            { merge: true },
          );
        } else {
          isFirstTimeUser = true;
          memberId = await nextSequentialIdSafe(prefixForRole(resolvedRole));
          await userRef.set({
            uid: decoded.uid,
            memberId,
            email: decoded.email ?? null,
            phone: typeof decoded.phone_number === 'string' ? decoded.phone_number : null,
            displayName: decoded.name || decoded.email || 'EataLyft User',
            role: resolvedRole,
            kycStatus: 'unverified',
            status: 'active',
            createdAt: nowIso,
            lastLoginAt: nowIso,
          });
          await db.collection('wallets').doc(decoded.uid).set(
            {
              uid: decoded.uid,
              memberId,
              balance: 0,
              balanceMinor: 0,
              availableBalanceMinor: 0,
              points: 0,
              currency: 'XAF',
              status: 'active',
            },
            { merge: true },
          );
        }
      }
    } catch (err) {
      console.warn('[auth/session] Firestore lookup/write failed:', err instanceof Error ? err.message : err);
      if (isStaffRole(resolvedRole)) {
        return NextResponse.json(
          { error: 'AUTH_PROFILE_UNAVAILABLE', code: 'AUTH_PROFILE_UNAVAILABLE', message: 'Administrator profile verification is temporarily unavailable. Please try again.' },
          { status: 503 },
        );
      }
      memberId = memberId || await nextSequentialIdSafe(prefixForRole(resolvedRole));
    }
  } else {
    if (isStaffRole(resolvedRole)) {
      return NextResponse.json(
        { error: 'AUTH_PROFILE_UNAVAILABLE', code: 'AUTH_PROFILE_UNAVAILABLE', message: 'Administrator profile verification is not configured.' },
        { status: 503 },
      );
    }
    memberId = await nextSequentialIdSafe(prefixForRole(resolvedRole));
  }

  if (isFirstTimeUser && decoded.email && !isStaffRole(resolvedRole)) {
    triggerWelcomeEmailWithPromo({
      uid: decoded.uid,
      email: decoded.email,
      displayName: decoded.name || null,
    }).catch(() => {});
  }

  const sessionId = randomUUID();
  try {
    await createSessionRecord(sessionId, decoded.uid, resolvedRole);
  } catch (err) {
    console.warn('[auth/session] Firestore session record write failed:', err instanceof Error ? err.message : err);
    if (isStaffRole(resolvedRole)) {
      return NextResponse.json(
        { error: 'AUTH_SESSION_STORE_UNAVAILABLE', code: 'AUTH_SESSION_STORE_UNAVAILABLE', message: 'Administrator session storage is temporarily unavailable. Please try again.' },
        { status: 503 },
      );
    }
  }

  const sessionCookie = await signSession({
    uid: decoded.uid,
    role: resolvedRole,
    email: decoded.email ?? null,
    platform,
    sessionId,
  });

  // Optional Redis cache write — never fails login
  try {
    const redis = getRedis();
    if (redis) {
      await redis.set(`session:${sessionId}`, JSON.stringify({ uid: decoded.uid, role: resolvedRole, platform }), 'EX', 3600);
    }
  } catch (err) {
    console.warn('[auth/session] Redis cache write skipped:', err instanceof Error ? err.message : err);
  }

  const cookie = buildCookieAttributes({ platform });
  const response = NextResponse.json({
    ok: true,
    uid: decoded.uid,
    memberId,
    role: resolvedRole,
    sessionToken: sessionCookie,
    expiresInSeconds: cookie.options.maxAge,
  });
  response.cookies.set({ ...cookie.options, name: SESSION_COOKIE, value: sessionCookie });
  return response;
}

async function nextSequentialIdSafe(prefix: Parameters<typeof nextSequentialId>[0]): Promise<string> {
  try {
    return await nextSequentialId(prefix);
  } catch {
    return `${prefix}${Date.now().toString().slice(-4)}`;
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const token = bearer || request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ authenticated: false }, { status: 401 });
  const session = await verifySession(token);
  if (!session) return NextResponse.json({ authenticated: false }, { status: 401 });
  return NextResponse.json({
    authenticated: true,
    uid: session.uid,
    role: session.role,
    email: session.email ?? null,
    platform: session.platform ?? 'web',
  });
}

export async function DELETE(): Promise<NextResponse> {
  const cookie = buildCookieAttributes({ clearing: true });
  const response = NextResponse.json({ ok: true });
  response.cookies.set({ ...cookie.options, name: SESSION_COOKIE, value: '', maxAge: 0 });
  return response;
}