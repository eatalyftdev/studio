import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery, withMysqlTransaction } from '@/lib/db/mysql';
import { requireWebPermission } from '@/lib/auth/web-session';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const CreateSchema=z.object({
  slug:z.string().regex(/^[a-z][a-z0-9_]{1,79}$/),
  name:z.string().trim().min(2).max(120),
  description:z.string().trim().max(255).optional(),
  permissions:z.array(z.string().min(1).max(120)).max(100),
});

export async function GET(request:NextRequest){
  const gate=await requireWebPermission(request,'roles.read');
  if(gate.error)return gate.error;
  try{
    const rows=await dbQuery<(RowDataPacket & {
      id:number;slug:string;name:string;description:string|null;is_system:number;
      permission_slug:string|null;permission_description:string|null;
    })[]>(
      `SELECT r.id,r.slug,r.name,r.description,r.is_system,
              p.slug AS permission_slug,p.description AS permission_description
       FROM roles r
       LEFT JOIN role_permissions rp ON rp.role_id=r.id
       LEFT JOIN permissions p ON p.id=rp.permission_id
       ORDER BY r.is_system DESC,r.name ASC,p.slug ASC`,
    );
    const roles=new Map<number,{id:number;slug:string;name:string;description:string;isSystem:boolean;permissions:string[]}>();
    for(const row of rows){
      if(!roles.has(row.id))roles.set(row.id,{
        id:row.id,slug:row.slug,name:row.name,description:row.description||'',
        isSystem:Boolean(row.is_system),permissions:[],
      });
      if(row.permission_slug)roles.get(row.id)!.permissions.push(row.permission_slug);
    }
    const permissions=await dbQuery<(RowDataPacket & {slug:string;description:string|null})[]>(
      'SELECT slug,description FROM permissions ORDER BY slug',
    );
    return NextResponse.json({roles:[...roles.values()],permissions},{headers:{'Cache-Control':'no-store, private'}});
  }catch(error){
    console.error('[/api/admin/roles] list failed:',error instanceof Error?error.message:'unknown');
    return NextResponse.json({error:'ROLE_LIST_FAILED'},{status:503});
  }
}

export async function POST(request:NextRequest){
  const gate=await requireWebPermission(request,'roles.manage');
  if(gate.error)return gate.error;
  const auth=gate.auth;
  let raw:unknown;
  try{raw=await request.json();}catch{return NextResponse.json({error:'INVALID_JSON'},{status:400});}
  const parsed=CreateSchema.safeParse(raw);
  if(!parsed.success)return NextResponse.json({error:'VALIDATION_ERROR',issues:parsed.error.issues},{status:400});
  try{
    const id=await withMysqlTransaction(async connection=>{
      const [existing]=await connection.execute<RowDataPacket[]>('SELECT id FROM roles WHERE slug=? LIMIT 1 FOR UPDATE',[parsed.data.slug]);
      if(existing.length)throw new Error('ROLE_EXISTS');
      const [inserted]=await connection.execute(
        'INSERT INTO roles (slug,name,description,is_system) VALUES (?,?,?,0)',
        [parsed.data.slug,parsed.data.name,parsed.data.description||null],
      );
      const roleId=(inserted as {insertId:number}).insertId;
      if(parsed.data.permissions.length){
        const [found]=await connection.execute<RowDataPacket[]>(
          `SELECT id,slug FROM permissions WHERE slug IN (${parsed.data.permissions.map(()=>'?').join(',')})`,
          parsed.data.permissions,
        );
        const ids=(found as Array<{id:number;slug:string}>);
        if(ids.length!==new Set(parsed.data.permissions).size)throw new Error('UNKNOWN_PERMISSION');
        for(const permission of ids){
          await connection.execute('INSERT INTO role_permissions (role_id,permission_id) VALUES (?,?)',[roleId,permission.id]);
        }
      }
      return roleId;
    });
    try{
      await writeAdminAuditLog({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'role.create',
        targetType: 'role',
        targetId: String(id),
        details: { slug: parsed.data.slug, permissions: parsed.data.permissions },
      });
    }catch{
      // audit failures never break the primary mutation
    }
    return NextResponse.json({success:true,id},{status:201});
  }catch(error){
    const message=error instanceof Error?error.message:'ROLE_CREATE_FAILED';
    if(message==='ROLE_EXISTS')return NextResponse.json({error:'ROLE_EXISTS'},{status:409});
    if(message==='UNKNOWN_PERMISSION')return NextResponse.json({error:'UNKNOWN_PERMISSION'},{status:400});
    console.error('[/api/admin/roles] create failed:',message);
    return NextResponse.json({error:'ROLE_CREATE_FAILED'},{status:503});
  }
}
