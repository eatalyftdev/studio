import { NextRequest,NextResponse } from 'next/server';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { withMysqlTransaction } from '@/lib/db/mysql';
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
  if(!/^\d+$/.test(roleId))return NextResponse.json({error:'INVALID_ROLE_ID'},{status:400});
  let raw:unknown;
  try{raw=await request.json();}catch{return NextResponse.json({error:'INVALID_JSON'},{status:400});}
  const parsed=UpdateSchema.safeParse(raw);
  if(!parsed.success||!Object.keys(parsed.data||{}).length)return NextResponse.json({error:'VALIDATION_ERROR'},{status:400});
  try{
    await withMysqlTransaction(async connection=>{
      const [roleRows]=await connection.execute<RowDataPacket[]>(
        'SELECT id,is_system FROM roles WHERE id=? FOR UPDATE',[Number(roleId)],
      );
      if(!roleRows.length)throw new Error('ROLE_NOT_FOUND');
      if(Number((roleRows[0] as {is_system:number}).is_system)===1)throw new Error('SYSTEM_ROLE_IMMUTABLE');
      if(parsed.data.name!==undefined||parsed.data.description!==undefined){
        await connection.execute(
          'UPDATE roles SET name=COALESCE(?,name),description=COALESCE(?,description) WHERE id=?',
          [parsed.data.name??null,parsed.data.description??null,Number(roleId)],
        );
      }
      if(parsed.data.permissions){
        let permissions:Array<{id:number;slug:string}>=[];
        if(parsed.data.permissions.length){
          const [found]=await connection.execute<RowDataPacket[]>(
            `SELECT id,slug FROM permissions WHERE slug IN (${parsed.data.permissions.map(()=>'?').join(',')})`,
            parsed.data.permissions,
          );
          permissions=found as Array<{id:number;slug:string}>;
          if(permissions.length!==new Set(parsed.data.permissions).size)throw new Error('UNKNOWN_PERMISSION');
        }
        await connection.execute('DELETE FROM role_permissions WHERE role_id=?',[Number(roleId)]);
        for(const permission of permissions){
          await connection.execute('INSERT INTO role_permissions (role_id,permission_id) VALUES (?,?)',[Number(roleId),permission.id]);
        }
      }
    });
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
    return NextResponse.json({success:true,roleId:Number(roleId)});
  }catch(error){
    const message=error instanceof Error?error.message:'ROLE_UPDATE_FAILED';
    const status=message==='ROLE_NOT_FOUND'?404:message==='SYSTEM_ROLE_IMMUTABLE'||message==='UNKNOWN_PERMISSION'?403:503;
    return NextResponse.json({error:message},{status});
  }
}

export async function DELETE(request:NextRequest,context:{params:Promise<{roleId:string}>}){
  const gate=await requireWebPermission(request,'roles.manage');
  if(gate.error)return gate.error;
  const auth=gate.auth;
  const {roleId}=await context.params;
  if(!/^\d+$/.test(roleId))return NextResponse.json({error:'INVALID_ROLE_ID'},{status:400});
  try{
    await withMysqlTransaction(async connection=>{
      const [rows]=await connection.execute<RowDataPacket[]>(
        'SELECT id,is_system FROM roles WHERE id=? FOR UPDATE',[Number(roleId)],
      );
      if(!rows.length)throw new Error('ROLE_NOT_FOUND');
      if(Number((rows[0] as {is_system:number}).is_system)===1)throw new Error('SYSTEM_ROLE_IMMUTABLE');
      const [assigned]=await connection.execute<RowDataPacket[]>(
        'SELECT uid FROM user_roles WHERE role_id=? LIMIT 1',[Number(roleId)],
      );
      if(assigned.length)throw new Error('ROLE_IN_USE');
      await connection.execute('DELETE FROM roles WHERE id=?',[Number(roleId)]);
    });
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
