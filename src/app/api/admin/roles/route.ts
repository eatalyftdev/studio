import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminFirestore } from '@/lib/firebase-admin';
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

async function listRolesAndPermissions(): Promise<{
  roles: Array<{id:string;slug:string;name:string;description:string;isSystem:boolean;permissions:string[]}>;
  permissions: Array<{slug:string;description:string|null}>;
}> {
  const db = getAdminFirestore();
  if (!db) return { roles: [], permissions: [] };
  const roleSnap = await db.collection('roles').orderBy('name','asc').get().catch(() => null);
  const permSnap = await db.collection('permissions').orderBy('slug','asc').get().catch(() => null);
  const permissions: Array<{slug:string;description:string|null}> = (permSnap?.docs.map(d => {
    const v = d.data();
    return { slug: d.id, description: String(v.description ?? '') };
  })) ?? [];
  const roles: Array<{id:string;slug:string;name:string;description:string;isSystem:boolean;permissions:string[]}> = [];
  for (const d of (roleSnap?.docs ?? [])) {
    const v = d.data();
    roles.push({
      id: d.id, slug: d.id, name: String(v.name || ''), description: String(v.description || ''),
      isSystem: Boolean(v.isSystem), permissions: Array.isArray(v.permissions) ? v.permissions : [],
    });
  }
  return { roles, permissions };
}

export async function GET(request:NextRequest){
  const gate=await requireWebPermission(request,'roles.read');
  if(gate.error)return gate.error;
  try{
    const { roles, permissions } = await listRolesAndPermissions();
    return NextResponse.json({roles,permissions},{headers:{'Cache-Control':'no-store, private'}});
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
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({error:'DB_OFFLINE'},{status:503});

    const existing = await db.collection('roles').doc(parsed.data.slug).get();
    if (existing.exists) throw new Error('ROLE_EXISTS');

    await db.collection('roles').doc(parsed.data.slug).set({
      slug: parsed.data.slug,
      name: parsed.data.name,
      description: parsed.data.description || '',
      isSystem: false,
      permissions: parsed.data.permissions,
      createdAt: new Date().toISOString(),
      createdBy: auth.uid,
    });
    try{
      await writeAdminAuditLog({
        actorUid: auth.uid,
        actorRole: auth.role,
        action: 'role.create',
        targetType: 'role',
        targetId: parsed.data.slug,
        details: { slug: parsed.data.slug, permissions: parsed.data.permissions },
      });
    }catch{
      // audit failures never break the primary mutation
    }
    return NextResponse.json({success:true,id:parsed.data.slug},{status:201});
  }catch(error){
    const message=error instanceof Error?error.message:'ROLE_CREATE_FAILED';
    if(message==='ROLE_EXISTS')return NextResponse.json({error:'ROLE_EXISTS'},{status:409});
    console.error('[/api/admin/roles] create failed:',message);
    return NextResponse.json({error:'ROLE_CREATE_FAILED'},{status:503});
  }
}
