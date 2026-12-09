import { NextRequest, NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery } from '@/lib/db/mysql';
import { validateSession } from '@/lib/auth/session-store';
import { canonicalRole } from '@/lib/auth/role-canonical';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    const claims = await verifySession(token);
    if (!claims?.uid || !claims.jti) return NextResponse.json({user:null},{status:200});

    const [session, rows] = await Promise.all([
      validateSession(claims.jti),
      dbQuery<(RowDataPacket & {
        uid:string;email:string|null;phone:string|null;full_name:string;status:string;role_slug:string;permission_slug:string|null;
      })[]>(
        `SELECT u.uid,u.email,u.phone,u.full_name,u.status,r.slug AS role_slug,p.slug AS permission_slug
         FROM users u
         INNER JOIN user_roles ur ON ur.uid=u.uid AND ur.status='active'
         INNER JOIN roles r ON r.id=ur.role_id
         LEFT JOIN role_permissions rp ON rp.role_id=r.id
         LEFT JOIN permissions p ON p.id=rp.permission_id
         WHERE u.uid=? AND u.status='active'`,
        [claims.uid],
      ),
    ]);

    if (!session || session.uid !== claims.uid || canonicalRole(session.role) !== canonicalRole(claims.role)) {
      return NextResponse.json({user:null},{status:200});
    }
    const activeRole = rows.find(row => canonicalRole(row.role_slug) === canonicalRole(claims.role));
    if (!activeRole) return NextResponse.json({user:null},{status:200});

    const permissions=[...new Set(rows.map(row=>row.permission_slug).filter((value):value is string=>Boolean(value)))];
    return NextResponse.json({
      user:{
        uid:activeRole.uid,email:activeRole.email,name:activeRole.full_name,
        phone:activeRole.phone,role:canonicalRole(activeRole.role_slug),
        status:activeRole.status,permissions,isSuperAdmin:canonicalRole(activeRole.role_slug)==='superadmin',
        mustChangePassword:claims.mustChangePassword===true,
      },
    },{headers:{'Cache-Control':'no-store, private'}});
  } catch (error) {
    console.error('[/api/auth/me] session verification failed:',error instanceof Error?error.message:'unknown');
    return NextResponse.json({error:'AUTH_DATABASE_UNAVAILABLE'},{status:503});
  }
}
