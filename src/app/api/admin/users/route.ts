import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery } from '@/lib/db/mysql';
import { adminAuth } from '@/lib/firebase/admin';
import { ensureFirebaseUserProfile } from '@/lib/auth/mariadb-users';
import { ROLE_META, type Role } from '@/lib/auth/roles';
import { requireWebPermission } from '@/lib/auth/web-session';
import { isAdminRole } from '@/lib/auth/role-canonical';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const CreateSchema=z.object({
  email:z.string().email().max(254),
  password:z.string().min(8).max(128),
  fullName:z.string().trim().min(2).max(160),
  phone:z.string().trim().min(6).max(32).optional().or(z.literal('')),
  role:z.string().min(1).max(80),
  profile:z.record(z.string(),z.unknown()).optional(),
});

export async function GET(request:NextRequest){
  const gate=await requireWebPermission(request,'users.read');
  if(gate.error)return gate.error;
  try{
    const rows=await dbQuery<(RowDataPacket & {
      uid:string;email:string|null;phone:string|null;full_name:string;status:string;
      profile_json:unknown;roles:string|null;wallet_balance_minor:number|string|null;
    })[]>(
      `SELECT u.uid,u.email,u.phone,u.full_name,u.status,u.profile_json,
              GROUP_CONCAT(DISTINCT r.slug ORDER BY ur.is_primary DESC,r.slug SEPARATOR ',') AS roles,
              w.available_balance_minor AS wallet_balance_minor
       FROM users u
       LEFT JOIN user_roles ur ON ur.uid=u.uid AND ur.status='active'
       LEFT JOIN roles r ON r.id=ur.role_id
       LEFT JOIN wallets w ON w.uid=u.uid
       GROUP BY u.uid,u.email,u.phone,u.full_name,u.status,u.profile_json,w.available_balance_minor
       ORDER BY u.created_at DESC LIMIT 500`,
    );
    return NextResponse.json({users:rows.map(row=>{
      let profile:Record<string,unknown>={};
      if(typeof row.profile_json==='string'){try{profile=JSON.parse(row.profile_json);}catch{}}
      else if(row.profile_json && typeof row.profile_json==='object')profile=row.profile_json as Record<string,unknown>;
      const names=row.full_name.trim().split(/\s+/);
      const roles=(row.roles||'').split(',').filter(Boolean);
      return {
        id:row.uid,uid:row.uid,email:row.email||'',phoneNumber:row.phone||'',
        firstName:names[0]||'',lastName:names.slice(1).join(''),
        fullName:row.full_name,role:roles[0]||'',roles,status:row.status,
        kycStatus:profile.kycStatus||'unverified',kycTier:profile.kycTier||0,
        walletBalance:Number(row.wallet_balance_minor||0),points:Number(profile.points||0),
      };
    })},{headers:{'Cache-Control':'no-store, private'}});
  }catch(error){
    console.error('[/api/admin/users] list failed:',error instanceof Error?error.message:'unknown');
    return NextResponse.json({error:'USER_LIST_FAILED'},{status:503});
  }
}

export async function POST(request:NextRequest){
  const gate=await requireWebPermission(request,'users.create');
  if(gate.error)return gate.error;
  let raw:unknown;
  try{raw=await request.json();}catch{return NextResponse.json({error:'INVALID_JSON'},{status:400});}
  const parsed=CreateSchema.safeParse(raw);
  if(!parsed.success)return NextResponse.json({error:'VALIDATION_ERROR',issues:parsed.error.issues},{status:400});
  const data=parsed.data;
  const roleRows=await dbQuery<(RowDataPacket & {
    id:number;slug:string;is_system:number;permission_slug:string|null;
  })[]>(
    `SELECT r.id,r.slug,r.is_system,p.slug AS permission_slug
       FROM roles r
       LEFT JOIN role_permissions rp ON rp.role_id=r.id
       LEFT JOIN permissions p ON p.id=rp.permission_id
      WHERE r.slug=?
      ORDER BY p.slug`,
    [data.role],
  );
  if(!roleRows.length)return NextResponse.json({error:'INVALID_ROLE'},{status:400});
  const rolePermissions=new Set(roleRows.map(row=>row.permission_slug).filter((value):value is string=>Boolean(value)));
  const privilegedPermissions=new Set([
    'admins.manage','roles.manage','permissions.manage','roles.assign','users.manage',
    'settings.manage','finance.manage','fees.manage','pricing.manage',
  ]);
  const requiresSuperAdmin=isAdminRole(data.role)||[...rolePermissions].some(permission=>privilegedPermissions.has(permission));
  if(requiresSuperAdmin){
    if(gate.auth.role!=='superadmin')return NextResponse.json({error:'FORBIDDEN'},{status:403});
    const adminGate=await requireWebPermission(request,'admins.manage');
    if(adminGate.error)return adminGate.error;
  }

  const defaultStatus = ['user','customer','rider'].includes(data.role)
    ? 'active'
    : (ROLE_META[data.role as Role]?.defaultStatus ?? 'pending');

  let createdUid:string|undefined;
  try{
    const user=await adminAuth.createUser({
      email:data.email.trim().toLowerCase(),
      password:data.password,
      displayName:data.fullName,
      ...(data.phone?{phoneNumber:data.phone}:{}),
    });
    createdUid=user.uid;
    await ensureFirebaseUserProfile({
      uid:user.uid,email:user.email,phone:user.phoneNumber||data.phone||null,
      fullName:data.fullName,role:data.role,emailVerified:false,phoneVerified:false,
      profile:{...(data.profile||{}),provisionedBy:gate.auth.uid,provisionedAt:new Date().toISOString()},
    });
    return NextResponse.json({success:true,uid:user.uid},{status:201});
  }catch(error){
    if(createdUid)await adminAuth.deleteUser(createdUid).catch(()=>undefined);
    const code=(error as {code?:string})?.code;
    if(code==='auth/email-already-exists'||code==='auth/phone-number-already-exists')
      return NextResponse.json({error:'IDENTITY_EXISTS'},{status:409});
    console.error('[/api/admin/users] create failed:',error instanceof Error?error.message:'unknown');
    return NextResponse.json({error:'USER_CREATE_FAILED'},{status:503});
  }
}
