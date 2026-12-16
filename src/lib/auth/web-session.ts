/**
 * Server-side authorization for cookie-authenticated web/admin routes.
 * The signed cookie identifies the session; MariaDB revalidates session,
 * account status, assigned role and permission on every request.
 *
 * Staff roles (super_admin/admin/wallet_operator/finance_reviewer/support/accountant)
 * are resolved via Firestore `admins/{uid}` when they are not present in the
 * MariaDB `users` table — staff never require a `users/{uid}` customer doc.
 */
import { NextRequest, NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery } from '@/lib/db/mysql';
import { validateSession } from '@/lib/auth/session-store';
import { canonicalRole, isAdminRole } from '@/lib/auth/role-canonical';
import { SESSION_COOKIE, verifySession } from '@/lib/session-jwt';
import { getAdminFirestore } from '@/lib/firebase-admin';

export interface WebAuthContext {
  uid:string;
  role:string;
  roleSlug:string;
  sessionId:string;
  permissions:Set<string>;
}

type AuthRow = RowDataPacket & {
  status:string;
  role_slug:string;
  permission_slug:string|null;
};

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
  const session=await validateSession(claims.jti);
  if(!session || session.uid!==claims.uid || canonicalRole(session.role)!==canonicalRole(claims.role))return null;

  const role = canonicalRole(claims.role);

  // ── Staff roles resolve via Firestore admins/{uid}, never requiring users/{uid} ──
  if (isAdminRole(role)) {
    let permissions: string[] = STAFF_PERMISSION_DEFAULTS[role] ?? [];

    const db = getAdminFirestore();
    if (db) {
      try {
        const doc = await db.collection('admins').doc(claims.uid).get();
        if (doc.exists) {
          const data = doc.data() || {};
          if (Array.isArray(data.permissions)) {
            permissions = data.permissions.filter((p: unknown): p is string => typeof p === 'string');
          } else if (role === 'superadmin' || role === 'admin') {
            permissions = ['*'];
          }
        }
      } catch {
        /* fall through to session-claims defaults */
      }
    }

    return {
      uid:claims.uid,
      role,
      roleSlug:role,
      sessionId:claims.jti,
      permissions:new Set(permissions),
    };
  }

  // ── Non-staff (customer, vendor, driver, etc.) resolve via MariaDB users table ──
  const rows=await dbQuery<AuthRow[]>(
    `SELECT u.status,r.slug AS role_slug,p.slug AS permission_slug
     FROM users u
     INNER JOIN user_roles ur ON ur.uid=u.uid AND ur.status='active'
     INNER JOIN roles r ON r.id=ur.role_id
     LEFT JOIN role_permissions rp ON rp.role_id=r.id
     LEFT JOIN permissions p ON p.id=rp.permission_id
     WHERE u.uid=? AND u.status='active'`,
    [claims.uid],
  );
  const roleRow=rows.find(row=>canonicalRole(row.role_slug)===canonicalRole(claims.role));
  if(!roleRow)return null;
  return {
    uid:claims.uid,
    role:canonicalRole(roleRow.role_slug),
    roleSlug:roleRow.role_slug,
    sessionId:claims.jti,
    permissions:new Set(rows
      .filter(row=>row.permission_slug)
      .map(row=>String(row.permission_slug))),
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
