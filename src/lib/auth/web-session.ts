/**
 * Server-side authorization for cookie-authenticated web/admin routes.
 * The signed cookie identifies the session; MariaDB revalidates session,
 * account status, assigned role and permission on every request.
 */
import { NextRequest, NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery } from '@/lib/db/mysql';
import { validateSession } from '@/lib/auth/session-store';
import { canonicalRole } from '@/lib/auth/role-canonical';
import { SESSION_COOKIE, verifySession } from '@/lib/session-jwt';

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

export async function getWebAuthContext(request:NextRequest):Promise<WebAuthContext|null>{
  const token=request.cookies.get(SESSION_COOKIE)?.value;
  const claims=await verifySession(token);
  if(!claims?.uid || !claims.jti || !claims.role)return null;
  const session=await validateSession(claims.jti);
  if(!session || session.uid!==claims.uid || canonicalRole(session.role)!==canonicalRole(claims.role))return null;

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
      .filter(row=>canonicalRole(row.role_slug)===canonicalRole(claims.role) && row.permission_slug)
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
    console.error('[web-rbac] MariaDB authorization lookup failed:',error instanceof Error?error.message:'unknown');
    return {error:NextResponse.json({error:'AUTH_DATABASE_UNAVAILABLE'},{status:503})};
  }
  if(!auth)return {error:NextResponse.json({error:'UNAUTHORIZED'},{status:401})};
  if(auth.role==='superadmin' || auth.permissions.has('*') || auth.permissions.has(permission))return {auth};
  return {error:NextResponse.json({error:'FORBIDDEN',requiredPermission:permission},{status:403})};
}
