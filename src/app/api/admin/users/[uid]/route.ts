import { NextRequest,NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { revokeAllSessions } from '@/lib/auth/session-store';
import { requireWebPermission } from '@/lib/auth/web-session';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function DELETE(request:NextRequest,context:{params:Promise<{uid:string}>}){
  const gate=await requireWebPermission(request,'users.manage');
  if(gate.error)return gate.error;
  const {uid}=await context.params;
  if(!uid || uid.length>128)return NextResponse.json({error:'INVALID_UID'},{status:400});
  if(uid===gate.auth.uid)return NextResponse.json({error:'CANNOT_DELETE_SELF'},{status:403});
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
    await (db ? db.collection('users').doc(uid).update({ status:'deleted', updatedAt: new Date().toISOString() }) : Promise.resolve());
    await revokeAllSessions(uid);
    await adminAuth.updateUser(uid,{disabled:true}).catch(()=>undefined);
    try{
      await writeAdminAuditLog({
        actorUid: gate.auth.uid,
        actorRole: gate.auth.role,
        action: 'user.soft_deleted',
        targetType: 'user',
        targetId: uid,
        details: { softDelete: true },
      });
    }catch{
      // audit failures never break the primary mutation
    }
    return NextResponse.json({success:true,uid,status:'deleted'});
  }catch(error){
    console.error('[/api/admin/users/:uid] delete failed:',error instanceof Error?error.message:'unknown');
    return NextResponse.json({error:'USER_DELETE_FAILED'},{status:503});
  }
}
