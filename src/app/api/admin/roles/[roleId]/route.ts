import { NextRequest,NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { requireWebPermission } from '@/lib/auth/web-session';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const UpdateSchema=z.object({
  name:z.string().trim().min(2).max(120).optional(),
  description:z.string().trim().max(255).optional(),
  permissions:z.array(z.string().min(1).max(120)).max(100).optional(),
});

export async function PATCH(request:NextRequest,context:{params:Promise<{roleId:string}>}){
  const gate=await requireWebPermission(request,'roles.manage');
  if(gate.error)return gate.error;
  const auth=gate.auth;
  const {roleId}=await context.params;
  let raw:unknown;
  try{raw=await request.json();}catch{return NextResponse.json({error:'INVALID_JSON'},{status:400});}
  const parsed=UpdateSchema.safeParse(raw);
  if(!parsed.success||!Object.keys(parsed.data||{}).length)return NextResponse.json({error:'VALIDATION_ERROR'},{status:400});
  try{
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({error:'DB_OFFLINE'},{status:503});

    const roleDoc = await db.collection('roles').doc(roleId).get();
    if (!roleDoc.exists) throw new Error('ROLE_NOT_FOUND');
    const v = roleDoc.data() ?? {};
    if (Boolean(v.isSystem)) throw new Error('SYSTEM_ROLE_IMMUTABLE');

    const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (parsed.data.name!==undefined) updates.name = parsed.data.name;
    if (parsed.data.description!==undefined) updates.description = parsed.data.description;
    if (parsed.data.permissions) updates.permissions = parsed.data.permissions;
    await db.collection('roles').doc(roleId).update(updates);

    try{
      await writeAdminAuditLog({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'role.update',
        targetType: 'role',
        targetId: roleId,
        details: { ...parsed.data },
      });
    }catch{
      // audit failures never break the primary mutation
    }
    return NextResponse.json({success:true,roleId});
  }catch(error){
    const message=error instanceof Error?error.message:'ROLE_UPDATE_FAILED';
    const status=message==='ROLE_NOT_FOUND'?404:message==='SYSTEM_ROLE_IMMUTABLE'?403:503;
    return NextResponse.json({error:message},{status});
  }
}

export async function DELETE(request:NextRequest,context:{params:Promise<{roleId:string}>}){
  const gate=await requireWebPermission(request,'roles.manage');
  if(gate.error)return gate.error;
  const auth=gate.auth;
  const {roleId}=await context.params;
  try{
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({error:'DB_OFFLINE'},{status:503});

    const roleDoc = await db.collection('roles').doc(roleId).get();
    if (!roleDoc.exists) throw new Error('ROLE_NOT_FOUND');
    const v = roleDoc.data() ?? {};
    if (Boolean(v.isSystem)) throw new Error('SYSTEM_ROLE_IMMUTABLE');
    const usersSnap = await db.collection('users').where('roles','array-contains',roleId).limit(1).get();
    if (!usersSnap.empty) throw new Error('ROLE_IN_USE');
    await db.collection('roles').doc(roleId).delete();

    try{
      await writeAdminAuditLog({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'role.delete',
        targetType: 'role',
        targetId: roleId,
        details: {},
      });
    }catch{
      // audit failures never break the primary mutation
    }
    return NextResponse.json({success:true});
  }catch(error){
    const message=error instanceof Error?error.message:'ROLE_DELETE_FAILED';
    const status=message==='ROLE_NOT_FOUND'?404:message==='SYSTEM_ROLE_IMMUTABLE'||message==='ROLE_IN_USE'?409:503;
    return NextResponse.json({error:message},{status});
  }
}
