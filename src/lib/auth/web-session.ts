/**
 * Server-side authorization for cookie-authenticated web/admin routes.
 * The signed cookie identifies the session; Firebase Firestore revalidates
 * account status, assigned role and permissions on every request.
 *
 * Staff roles (super_admin/admin/wallet_operator/finance_reviewer/support/accountant)
 * are resolved exclusively via Firestore `admins/{uid}`; staff never require
 * a `users/{uid}` customer document.
 */
import { NextRequest, NextResponse } from 'next/server';
import { validateSession } from '@/lib/auth/session-store';
import { canonicalRole, isAdminRole, isStaffRole } from '@/lib/auth/role-canonical';
import { isSessionRecordValid } from '@/lib/auth/session-claims';
import { SESSION_COOKIE, verifySession } from '@/lib/session-jwt';
import { getAdminFirestore } from '@/lib/firebase-admin';

export interface WebAuthContext {
  uid:string;
  role:string;
  roleSlug:string;
  sessionId:string;
  permissions:Set<string>;
}

const STAFF_PERMISSION_DEFAULTS: Record<string, string[]> = {
  superadmin: ['*'],
  admin: ['*'],
  wallet_operator: ['transactions', 'payouts', 'commissions', 'wallets', 'refunds'],
  finance_reviewer: ['transactions', 'payouts', 'commissions', 'wallets', 'currencies:view'],
  support: ['tickets', 'users', 'messages'],
  accountant: ['transactions', 'payouts', 'commissions', 'currencies:view'],
};

export async function getWebAuthContext(request:NextRequest):Promise<WebAuthContext|null>{
  const token=request.cookies.get(SESSION_COOKIE)?.value;
  const claims=await verifySession(token);
  if(!claims?.uid || !claims.jti || !claims.role)return null;
  const session=await validateSession(claims.jti, claims.uid);
  if(!isSessionRecordValid(session, { uid: claims.uid, role: claims.role }))return null;

  const db = getAdminFirestore();
  if (!db) return null;
  const role = canonicalRole(claims.role);

  // ── Staff roles resolve via Firestore admins/{uid}, never requiring users/{uid} ──
  if (isAdminRole(role)) {
    const adminDoc = await db.collection('admins').doc(claims.uid).get();
    if (!adminDoc.exists) return null;
    const data = adminDoc.data() || {};
    const storedRole = canonicalRole(data.role);
    if (
      !isStaffRole(storedRole) || storedRole !== role || data.active === false ||
      ['suspended', 'inactive', 'disabled'].includes(String(data.status || '').toLowerCase())
    ) return null;
    const permissions: string[] = Array.isArray(data.permissions)
      ? data.permissions.filter((p: unknown): p is string => typeof p === 'string')
      : (role === 'superadmin' || role === 'admin')
        ? ['*']
        : (STAFF_PERMISSION_DEFAULTS[role] ?? []);

    return {
      uid:claims.uid,
      role,
      roleSlug:role,
      sessionId:claims.jti,
      permissions:new Set(permissions),
    };
  }

  // Non-staff users are resolved from Firebase, not MariaDB.
  const userDoc = await db.collection('users').doc(claims.uid).get();
  if (!userDoc.exists) return null;
  const userData = userDoc.data() || {};
  const storedRole = canonicalRole(userData.role || role);
  if (isStaffRole(storedRole) || storedRole !== role || String(userData.status || 'active').toLowerCase() !== 'active') return null;
  const permissions = Array.isArray(userData.permissions)
    ? userData.permissions.filter((p: unknown): p is string => typeof p === 'string')
    : [];
  return {
    uid: claims.uid,
    role: storedRole,
    roleSlug: storedRole,
    sessionId: claims.jti,
    permissions: new Set(permissions),
  };
}

export async function requireWebPermission(
  request:NextRequest,
  permission:string,
):Promise<{auth:WebAuthContext;error?:never}|{auth?:never;error:NextResponse}>{
  let auth:WebAuthContext|null;
  try{auth=await getWebAuthContext(request);}
  catch(error){
    console.error('[web-rbac] Authorization lookup failed:',error instanceof Error?error.message:'unknown');
    return {error:NextResponse.json({error:'AUTH_DATABASE_UNAVAILABLE'},{status:503})};
  }
  if(!auth)return {error:NextResponse.json({error:'UNAUTHORIZED'},{status:401})};
  if(auth.role==='superadmin' || auth.permissions.has('*') || auth.permissions.has(permission))return {auth};
  return {error:NextResponse.json({error:'FORBIDDEN',requiredPermission:permission},{status:403})};
}
