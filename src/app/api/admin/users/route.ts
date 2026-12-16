import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { adminAuth } from '@/lib/firebase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { ensureFirebaseUserProfile } from '@/lib/auth/mariadb-users';
import { ROLE_META, type Role } from '@/lib/auth/roles';
import { requireWebPermission } from '@/lib/auth/web-session';
import { isAdminRole } from '@/lib/auth/role-canonical';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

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

async function listUsers(): Promise<{
  id:string;uid:string;email:string;phoneNumber:string;firstName:string;lastName:string;
  fullName:string;role:string;roles:string[];status:string;kycStatus:string;kycTier:number;
  walletBalance:number;points:number;
}[]> {
  const db = getAdminFirestore();
  if (!db) return [];
  const snap = await db.collection('users').orderBy('createdAt','desc').limit(500).get()
    .catch(() => null);
  if (!snap) return [];
  return snap.docs.map(d => {
    const v = d.data();
    const roles: string[] = Array.isArray(v.roles) ? v.roles : (v.role ? [v.role] : []);
    const names = String(v.fullName || '').trim().split(/\s+/);
    return {
      id: d.id, uid: d.id,
      email: String(v.email || ''),
      phoneNumber: String(v.phoneNumber || v.phone || ''),
      firstName: names[0] || '',
      lastName: names.slice(1).join(''),
      fullName: String(v.fullName || ''),
      role: roles[0] || '',
      roles,
      status: String(v.status || 'active'),
      kycStatus: String(v.kycStatus || 'unverified'),
      kycTier: Number(v.kycTier || 0),
      walletBalance: Number(v.walletBalance || 0),
      points: Number(v.points || 0),
    };
  });
}

export async function GET(request:NextRequest){
  const gate=await requireWebPermission(request,'users.read');
  if(gate.error)return gate.error;
  try{
    const users = await listUsers();
    return NextResponse.json({users},{headers:{'Cache-Control':'no-store, private'}});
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

  const db = getAdminFirestore();
  const roleDoc = db ? await db.collection('roles').doc(data.role).get().catch(() => null) : null;
  if (!roleDoc || !roleDoc.exists) return NextResponse.json({error:'INVALID_ROLE'},{status:400});
  const roleData = roleDoc.data() ?? {};
  const rolePermissions: string[] = Array.isArray(roleData.permissions) ? roleData.permissions : [];
  const privilegedPermissions=new Set([
    'admins.manage','roles.manage','permissions.manage','roles.assign','users.manage',
    'settings.manage','finance.manage','fees.manage','pricing.manage',
  ]);
  const requiresSuperAdmin=isAdminRole(data.role)||rolePermissions.some(p=>privilegedPermissions.has(p));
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
    try{
      await writeAdminAuditLog({
        actorUid: gate.auth.uid,
        actorRole: gate.auth.role,
        action: 'user.create',
        targetType: 'user',
        targetId: user.uid,
        details: { email: data.email, role: data.role },
      });
    }catch{
      // audit failures never break the primary mutation
    }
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
