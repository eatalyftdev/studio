import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { dbExecute, dbQuery } from '@/lib/db/mysql';
import { adminAuth } from '@/lib/firebase/admin';
import { revokeAllSessions } from '@/lib/auth/session-store';
import { requireWebPermission } from '@/lib/auth/web-session';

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
    const result=await dbExecute("UPDATE users SET status=?,updated_at=UTC_TIMESTAMP(3) WHERE uid=? AND status<>'deleted'",[parsed.data.status,uid]);
    if(result.affectedRows!==1)return NextResponse.json({error:'USER_NOT_FOUND'},{status:404});
    await adminAuth.updateUser(uid,{disabled:parsed.data.status==='suspended'}).catch(()=>undefined);
    if(parsed.data.status==='suspended')await revokeAllSessions(uid);
    await dbExecute(
      'INSERT INTO audit_logs (actor_uid,action,entity_type,entity_id,metadata) VALUES (?,?,?,?,?)',
      [gate.auth.uid,'user_status_changed','user',uid,JSON.stringify({status:parsed.data.status})],
    );
    return NextResponse.json({success:true,uid,status:parsed.data.status});
  }catch(error){
    console.error('[/api/admin/users/:uid/status] failed:',error instanceof Error?error.message:'unknown');
    return NextResponse.json({error:'USER_STATUS_UPDATE_FAILED'},{status:503});
  }
}
