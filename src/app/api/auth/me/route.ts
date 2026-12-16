import { NextRequest, NextResponse } from 'next/server';
import { validateSession } from '@/lib/auth/session-store';
import { canonicalRole, isAdminRole, isStaffRole } from '@/lib/auth/role-canonical';
import { isSessionRecordValid } from '@/lib/auth/session-claims';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STAFF_PERMISSION_DEFAULTS: Record<string, string[]> = {
  superadmin: ['*'],
  admin: ['*'],
  wallet_operator: ['transactions', 'payouts', 'commissions', 'wallets', 'refunds'],
  finance_reviewer: ['transactions', 'payouts', 'commissions', 'wallets', 'currencies:view'],
  support: ['tickets', 'users', 'messages'],
  accountant: ['transactions', 'payouts', 'commissions', 'currencies:view'],
};

export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    const claims = await verifySession(token);
    if (!claims?.uid || !claims.jti) return NextResponse.json({ user: null }, { status: 200 });

    const session = await validateSession(claims.jti, claims.uid);
    if (!isSessionRecordValid(session, { uid: claims.uid, role: claims.role })) {
      return NextResponse.json({ user: null }, { status: 200 });
    }

    const db = getAdminFirestore();
    if (!db) throw new Error('FIRESTORE_UNAVAILABLE');
    const role = canonicalRole(claims.role);

    // ── Staff roles resolve via Firestore admins/{uid}, never requiring users/{uid} ──
    if (isAdminRole(role)) {
      const adminDoc = await db.collection('admins').doc(claims.uid).get();
      if (!adminDoc.exists) return NextResponse.json({ user: null }, { status: 200 });
      const adminData = adminDoc.data() || {};
      const firestoreRole = canonicalRole(adminData.role);
      if (
        !isStaffRole(firestoreRole) ||
        firestoreRole !== role ||
        adminData.active === false ||
        ['suspended', 'inactive', 'disabled'].includes(String(adminData.status || '').toLowerCase())
      ) {
        return NextResponse.json({ user: null }, { status: 200 });
      }
      const permissions: string[] = Array.isArray(adminData.permissions)
        ? adminData.permissions.filter((p: unknown): p is string => typeof p === 'string')
        : (firestoreRole === 'superadmin' || firestoreRole === 'admin')
          ? ['*']
          : (STAFF_PERMISSION_DEFAULTS[firestoreRole] ?? []);

      return NextResponse.json({
        user: {
          uid: claims.uid,
          email: claims.email ?? null,
          name: claims.email ?? null,
          phone: null,
          role: firestoreRole,
          status: 'active',
          permissions,
          isSuperAdmin: firestoreRole === 'superadmin',
          mustChangePassword: claims.mustChangePassword === true,
        },
      }, { headers: { 'Cache-Control': 'no-store, private' } });
    }

    // Non-staff profiles are resolved from Firebase Firestore; MariaDB is not
    // part of the runtime authentication or authorization path.
    const userDoc = await db.collection('users').doc(claims.uid).get();
    if (!userDoc.exists) return NextResponse.json({ user: null }, { status: 200 });
    const userData = userDoc.data() || {};
    const profileRole = canonicalRole(userData.role || role);
    const status = String(userData.status || 'active').toLowerCase();
    if (isStaffRole(profileRole) || profileRole !== role || status !== 'active') {
      return NextResponse.json({ user: null }, { status: 200 });
    }
    const permissions: string[] = Array.isArray(userData.permissions)
      ? userData.permissions.filter((p: unknown): p is string => typeof p === 'string')
      : [];
    return NextResponse.json({
      user: {
        uid: claims.uid,
        email: userData.email ?? claims.email ?? null,
        name: userData.displayName ?? userData.fullName ?? userData.full_name ?? claims.email ?? null,
        phone: userData.phone ?? userData.phoneNumber ?? null,
        role: profileRole,
        status,
        permissions,
        isSuperAdmin: false,
        mustChangePassword: claims.mustChangePassword === true,
      },
    }, { headers: { 'Cache-Control': 'no-store, private' } });
  } catch (error) {
    console.error('[/api/auth/me] session verification failed:', error instanceof Error ? error.message : 'unknown');
    return NextResponse.json({ error: 'AUTH_DATABASE_UNAVAILABLE' }, { status: 503 });
  }
}
