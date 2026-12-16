import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { revokeAllSessions } from '@/lib/auth/session-store';
import { isAdminRole } from '@/lib/auth/role-canonical';
import { requireWebPermission } from '@/lib/auth/web-session';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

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
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({error:'DB_OFFLINE'},{status:503});

    const userDoc = await db.collection('users').doc(uid).get();
    if (!userDoc.exists) throw new Error('USER_NOT_FOUND');
    const v = userDoc.data() ?? {};
    const currentRoles: string[] = Array.isArray(v.roles) ? v.roles : (v.role ? [v.role] : []);
    if (currentRoles.includes('super_admin') && gate.auth.role!=='superadmin')
      throw new Error('SUPER_ADMIN_TARGET_PROTECTED');

    const roleDoc = await db.collection('roles').doc(roleSlug).get();
    if (!roleDoc.exists) throw new Error('ROLE_NOT_FOUND');
    const roleData = roleDoc.data() ?? {};
    const isSystemRole = Boolean(roleData.isSystem);
    const rolePermissions: string[] = Array.isArray(roleData.permissions) ? roleData.permissions : [];
    const privilegedPermissions=new Set([
      'admins.manage','roles.manage','permissions.manage','roles.assign',
      'users.manage','finance.manage','settings.manage','fees.manage','pricing.manage',
    ]);
    const carriesPrivilegedAccess=rolePermissions.some(p=>privilegedPermissions.has(p));
    if(carriesPrivilegedAccess && gate.auth.role!=='superadmin')
      throw new Error('PRIVILEGED_ROLE_ASSIGNMENT_RESTRICTED');

    if(active){
      const nextRoles = isSystemRole ? [roleSlug] : [...currentRoles.filter(r=>r!==roleSlug), roleSlug];
      await db.collection('users').doc(uid).update({
        roles: nextRoles,
        role: isSystemRole ? roleSlug : (currentRoles[0] || roleSlug),
        updatedAt: new Date().toISOString(),
      });
    } else {
      if(roleSlug==='super_admin')throw new Error('SUPER_ADMIN_REVOCATION_RESTRICTED');
      const nextRoles = currentRoles.filter(r=>r!==roleSlug);
      const systemRoles = nextRoles.filter(r=>{
        // re-check system status roughly by name; keep it simple
        return ['super_admin','admin','accountant'].includes(r);
      });
      if (systemRoles.length===0) throw new Error('LAST_ROLE_REQUIRED');
      await db.collection('users').doc(uid).update({
        roles: nextRoles,
        role: nextRoles[0] || 'user',
        updatedAt: new Date().toISOString(),
      });
    }

    if(roleSlug==='super_admin' && active){
      const adminsSnap = await db.collection('users').where('roles','array-contains','super_admin').get();
      if (adminsSnap.empty) throw new Error('SUPER_ADMIN_ASSIGNMENT_FAILED');
    }

    await revokeAllSessions(uid);
    try{
      await writeAdminAuditLog({
        actorUid: gate.auth.uid,
        actorRole: gate.auth.role,
        action: active?'role_assigned':'role_revoked',
        targetType: 'user',
        targetId: uid,
        details: { roleSlug },
      });
    }catch{
      // audit failures never break the primary mutation
    }
    return NextResponse.json({success:true,uid,roleSlug,active});
  }catch(error){
    const message=error instanceof Error?error.message:'ROLE_ASSIGNMENT_FAILED';
    const status=message==='USER_NOT_FOUND'||message==='ROLE_NOT_FOUND'?404:
      ['SUPER_ADMIN_REVOCATION_RESTRICTED','SUPER_ADMIN_TARGET_PROTECTED','LAST_ROLE_REQUIRED','PRIVILEGED_ROLE_ASSIGNMENT_RESTRICTED'].includes(message)?403:503;
    console.error('[/api/admin/users/:uid/role] failed:',message);
    return NextResponse.json({error:message},{status});
  }
}
