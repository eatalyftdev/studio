import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { adminAuth } from '@/lib/firebase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { revokeAllSessions } from '@/lib/auth/session-store';
import { requireWebPermission } from '@/lib/auth/web-session';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const BodySchema=z.object({status:z.enum(['active','suspended'])});

export async function PATCH(request:NextRequest,context:{params:Promise<{uid:string}>}){
  const gate=await requireWebPermission(request,'users.manage');
  if(gate.error)return gate.error;
  const {uid}=await context.params;
  if(!uid || uid.length>128)return NextResponse.json({error:'INVALID_UID'},{status:400});
  if(uid===gate.auth.uid)return NextResponse.json({error:'CANNOT_CHANGE_OWN_STATUS'},{status:403});
  let raw:unknown;
  try{raw=await request.json();}catch{return NextResponse.json({error:'INVALID_JSON'},{status:400});}
  const parsed=BodySchema.safeParse(raw);
  if(!parsed.success)return NextResponse.json({error:'VALIDATION_ERROR'},{status:400});
  try{
    const db = getAdminFirestore();
    const userDoc = db ? await db.collection('users').doc(uid).get().catch(() => null) : null;
    if (!userDoc || !userDoc.exists) return NextResponse.json({error:'USER_NOT_FOUND'},{status:404});
    const v = userDoc.data() ?? {};
    const roles: string[] = Array.isArray(v.roles) ? v.roles : (v.role ? [v.role] : []);
    if (roles.includes('super_admin'))
      return NextResponse.json({error:'SUPER_ADMIN_PROTECTED'},{status:403});
    if (roles.some(r=>['admin','super_admin','accountant'].includes(r))){
      const adminGate=await requireWebPermission(request,'admins.manage');
      if(adminGate.error)return adminGate.error;
    }
    await (db ? db.collection('users').doc(uid).update({ status: parsed.data.status, updatedAt: new Date().toISOString() }) : Promise.resolve());
    await adminAuth.updateUser(uid,{disabled:parsed.data.status==='suspended'}).catch(()=>undefined);
    if(parsed.data.status==='suspended')await revokeAllSessions(uid);
    try{
      await writeAdminAuditLog({
        actorUid: gate.auth.uid,
        actorRole: gate.auth.role,
        action: 'user.status_changed',
        targetType: 'user',
        targetId: uid,
        details: { status: parsed.data.status },
      });
    }catch{
      // audit failures never break the primary mutation
    }
    return NextResponse.json({success:true,uid,status:parsed.data.status});
  }catch(error){
    console.error('[/api/admin/users/:uid/status] failed:',error instanceof Error?error.message:'unknown');
    return NextResponse.json({error:'USER_STATUS_UPDATE_FAILED'},{status:503});
  }
}
