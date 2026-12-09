import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { withMysqlTransaction, dbExecute } from '@/lib/db/mysql';
import { revokeAllSessions } from '@/lib/auth/session-store';
import { isAdminRole } from '@/lib/auth/role-canonical';
import { requireWebPermission } from '@/lib/auth/web-session';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const BodySchema=z.object({
  roleSlug:z.string().min(1).max(80),
  active:z.boolean().optional().default(true),
});

export async function PATCH(request:NextRequest,context:{params:Promise<{uid:string}>}){
  const gate=await requireWebPermission(request,'roles.assign');
  if(gate.error)return gate.error;
  const {uid}=await context.params;
  if(!uid || uid.length>128)return NextResponse.json({error:'INVALID_UID'},{status:400});
  if(uid===gate.auth.uid)return NextResponse.json({error:'CANNOT_CHANGE_OWN_ROLE'},{status:403});
  let raw:unknown;
  try{raw=await request.json();}catch{return NextResponse.json({error:'INVALID_JSON'},{status:400});}
  const parsed=BodySchema.safeParse(raw);
  if(!parsed.success)return NextResponse.json({error:'VALIDATION_ERROR'},{status:400});
  const {roleSlug,active}=parsed.data;

  if(roleSlug==='super_admin' && gate.auth.role!=='superadmin')
    return NextResponse.json({error:'SUPER_ADMIN_ASSIGNMENT_RESTRICTED'},{status:403});
  if(isAdminRole(roleSlug)){
    const adminGate=await requireWebPermission(request,'admins.manage');
    if(adminGate.error)return adminGate.error;
  }

  try{
    await withMysqlTransaction(async connection=>{
      const [targetRows]=await connection.execute<RowDataPacket[]>(
        'SELECT uid,status FROM users WHERE uid=? FOR UPDATE',[uid],
      );
      if(!targetRows.length)throw new Error('USER_NOT_FOUND');
      const [targetRoleRows]=await connection.execute<RowDataPacket[]>(
        `SELECT r.slug FROM user_roles ur JOIN roles r ON r.id=ur.role_id
         WHERE ur.uid=? AND ur.status='active' FOR UPDATE`,[uid],
      );
      if((targetRoleRows as Array<{slug:string}>).some(row=>row.slug==='super_admin') && gate.auth.role!=='superadmin')
        throw new Error('SUPER_ADMIN_TARGET_PROTECTED');
      const [roleRows]=await connection.execute<RowDataPacket[]>(
        'SELECT id,slug,is_system FROM roles WHERE slug=? LIMIT 1',[roleSlug],
      );
      if(!roleRows.length)throw new Error('ROLE_NOT_FOUND');
      const roleId=Number((roleRows[0] as {id:number}).id);
      const [permissionRows]=await connection.execute<RowDataPacket[]>(
        `SELECT p.slug FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id
         WHERE rp.role_id=?`,[roleId],
      );
      const privilegedPermissions=new Set([
        'admins.manage','roles.manage','permissions.manage','roles.assign',
        'users.manage','finance.manage','settings.manage','fees.manage','pricing.manage',
      ]);
      const carriesPrivilegedAccess=(permissionRows as Array<{slug:string}>).some(row=>privilegedPermissions.has(row.slug));
      if(carriesPrivilegedAccess && gate.auth.role!=='superadmin')
        throw new Error('PRIVILEGED_ROLE_ASSIGNMENT_RESTRICTED');
      const isSystemRole=Number((roleRows[0] as {is_system:number}).is_system)===1;

      if(active){
        await connection.execute(
          `INSERT INTO user_roles (uid,role_id,is_primary,status,assigned_by)
           VALUES (?,?,?,'active',?)
           ON DUPLICATE KEY UPDATE status='active',is_primary=VALUES(is_primary),assigned_by=VALUES(assigned_by),assigned_at=UTC_TIMESTAMP(3)`,
          [uid,roleId,isSystemRole?1:0,gate.auth.uid],
        );
        // System roles select the dashboard identity. Custom roles are additive
        // permission bundles and must not replace the user's primary portal.
        if(isSystemRole){
          await connection.execute(
            'UPDATE user_roles SET is_primary=0 WHERE uid=? AND role_id<>? AND status=\'active\'',
            [uid,roleId],
          );
        }
      }else{
        if(roleSlug==='super_admin')throw new Error('SUPER_ADMIN_REVOCATION_RESTRICTED');
        const [primary]=await connection.execute<RowDataPacket[]>(
          'SELECT is_primary FROM user_roles WHERE uid=? AND role_id=? AND status=\'active\' FOR UPDATE',
          [uid,roleId],
        );
        await connection.execute(
          `UPDATE user_roles SET status='revoked',is_primary=0
           WHERE uid=? AND role_id=? AND status='active'`,
          [uid,roleId],
        );
        if(primary.length && Number((primary[0] as {is_primary:number}).is_primary)===1){
          await connection.execute(
            `UPDATE user_roles ur JOIN roles r ON r.id=ur.role_id SET ur.is_primary=1
             WHERE ur.uid=? AND ur.status='active' AND r.is_system=1 ORDER BY ur.assigned_at ASC LIMIT 1`,
            [uid],
          );
        }
      }

      if(roleSlug==='super_admin' && active){
        const [countRows]=await connection.execute<RowDataPacket[]>(
          `SELECT COUNT(*) AS total FROM user_roles ur
           JOIN roles r ON r.id=ur.role_id
           WHERE r.slug='super_admin' AND ur.status='active'`,
        );
        if(Number((countRows[0] as {total:number|string}).total)<1)throw new Error('SUPER_ADMIN_ASSIGNMENT_FAILED');
      }
      const [remainingRoles]=await connection.execute<RowDataPacket[]>(
        `SELECT ur.role_id FROM user_roles ur JOIN roles r ON r.id=ur.role_id
         WHERE ur.uid=? AND ur.status='active' AND ur.is_primary=1 AND r.is_system=1 LIMIT 1`,[uid],
      );
      if(!remainingRoles.length)throw new Error('LAST_ROLE_REQUIRED');
    });
    // A changed role invalidates existing tokens/sessions so the user must
    // authenticate again and receive a token bound to the newly assigned role.
    await revokeAllSessions(uid);
    await dbExecute(
      'INSERT INTO audit_logs (actor_uid,action,entity_type,entity_id,metadata) VALUES (?,?,?,?,?)',
      [gate.auth.uid,active?'role_assigned':'role_revoked','user',uid,JSON.stringify({roleSlug})],
    );
    return NextResponse.json({success:true,uid,roleSlug,active});
  }catch(error){
    const message=error instanceof Error?error.message:'ROLE_ASSIGNMENT_FAILED';
    const status=message==='USER_NOT_FOUND'||message==='ROLE_NOT_FOUND'?404:
      ['SUPER_ADMIN_REVOCATION_RESTRICTED','SUPER_ADMIN_TARGET_PROTECTED','LAST_ROLE_REQUIRED','PRIVILEGED_ROLE_ASSIGNMENT_RESTRICTED'].includes(message)?403:503;
    console.error('[/api/admin/users/:uid/role] failed:',message);
    return NextResponse.json({error:message},{status});
  }
}
