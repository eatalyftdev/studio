import { NextRequest,NextResponse } from 'next/server';
import { dbExecute, dbQuery } from '@/lib/db/mysql';
import { adminAuth } from '@/lib/firebase/admin';
import { revokeAllSessions } from '@/lib/auth/session-store';
import { requireWebPermission } from '@/lib/auth/web-session';

export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function DELETE(request:NextRequest,context:{params:Promise<{uid:string}>}){
  const gate=await requireWebPermission(request,'users.manage');
  if(gate.error)return gate.error;
  const {uid}=await context.params;
  if(!uid || uid.length>128)return NextResponse.json({error:'INVALID_UID'},{status:400});
  if(uid===gate.auth.uid)return NextResponse.json({error:'CANNOT_DELETE_SELF'},{status:403});
  try{
    const roleRows=await dbQuery<(import('mysql2/promise').RowDataPacket & {slug:string})[]>(
      `SELECT r.slug FROM user_roles ur JOIN roles r ON r.id=ur.role_id
       WHERE ur.uid=? AND ur.status='active'`,[uid],
    );
    if(roleRows.some(row=>row.slug==='super_admin'))
      return NextResponse.json({error:'SUPER_ADMIN_PROTECTED'},{status:403});
    if(roleRows.some(row=>['admin','super_admin','accountant'].includes(row.slug))){
      const adminGate=await requireWebPermission(request,'admins.manage');
      if(adminGate.error)return adminGate.error;
    }
    const result=await dbExecute(
      "UPDATE users SET status='deleted',updated_at=UTC_TIMESTAMP(3) WHERE uid=? AND status<>'deleted'",
      [uid],
    );
    if(result.affectedRows!==1)return NextResponse.json({error:'USER_NOT_FOUND'},{status:404});
    await revokeAllSessions(uid);
    await adminAuth.updateUser(uid,{disabled:true}).catch(()=>undefined);
    await dbExecute(
      "UPDATE user_roles SET status='revoked',is_primary=0 WHERE uid=? AND status='active'",
      [uid],
    );
    await dbExecute(
      "INSERT INTO audit_logs (actor_uid,action,entity_type,entity_id,metadata) VALUES (?,'user_soft_deleted','user',?,?)",
      [gate.auth.uid,uid,JSON.stringify({softDelete:true})],
    );
    return NextResponse.json({success:true,uid,status:'deleted'});
  }catch(error){
    console.error('[/api/admin/users/:uid] delete failed:',error instanceof Error?error.message:'unknown');
    return NextResponse.json({error:'USER_DELETE_FAILED'},{status:503});
  }
}
