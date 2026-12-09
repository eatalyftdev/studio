/**
 * Firebase Authentication sign-in + MariaDB application session exchange.
 * The application never stores or compares user passwords.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { adminAuth } from '@/lib/firebase/admin';
import { canonicalRole } from '@/lib/auth/role-canonical';
import { dbQuery, dbExecute } from '@/lib/db/mysql';
import { signAccessToken, signRefreshToken } from '@/lib/auth/jwt-tokens';
import { createSession, rotateRefreshToken } from '@/lib/auth/session-store';
import { ACCESS_TTL, type UserRole } from '@/lib/auth/types';
import { getClientIp, serverRateLimit, rateLimitResponse, handleCors } from '@/lib/api-auth';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const LoginSchema=z.object({email:z.string().email(),password:z.string().min(1),role:z.string().optional()});

async function firebaseEmailSignin(email:string,password:string) {
  const apiKey=process.env.FIREBASE_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if(!apiKey)throw new Error('FIREBASE_API_KEY_NOT_CONFIGURED');
  const response=await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({email,password,returnSecureToken:true}),
  });
  const payload=await response.json();
  if(!response.ok)throw new Error(payload?.error?.message || 'INVALID_CREDENTIALS');
  return payload as {localId:string;idToken:string;email:string};
}

export async function POST(request:NextRequest) {
  const preflight=handleCors(request);if(preflight)return preflight;
  const ip=getClientIp(request);
  const limit=serverRateLimit(ip,'/api/v2/auth/login',8,60_000);
  if(!limit.allowed)return rateLimitResponse(limit.resetAt);
  let body:unknown;
  try{body=await request.json();}catch{return NextResponse.json({error:'INVALID_JSON'},{status:400});}
  const parsed=LoginSchema.safeParse(body);
  if(!parsed.success)return NextResponse.json({error:'VALIDATION_ERROR',issues:parsed.error.issues},{status:400});

  try{
    const email=parsed.data.email.trim().toLowerCase();
    const firebase=await firebaseEmailSignin(email,parsed.data.password);
    const decoded=await adminAuth.verifyIdToken(firebase.idToken);
    if(decoded.uid!==firebase.localId)throw new Error('FIREBASE_UID_MISMATCH');

    const rows=await dbQuery<(RowDataPacket & {
      uid:string;email:string|null;phone:string|null;full_name:string;status:string;
      profile_json:unknown;role_slug:string;
    })[]>(
      `SELECT u.uid,u.email,u.phone,u.full_name,u.status,u.profile_json,r.slug AS role_slug
       FROM users u
       INNER JOIN user_roles ur ON ur.uid=u.uid AND ur.status='active'
       INNER JOIN roles r ON r.id=ur.role_id
       WHERE u.uid=? AND u.email_normalized=? AND u.status IN ('active','pending','suspended','deleted')
       ORDER BY ur.is_primary DESC,r.slug ASC`,
      [decoded.uid,email],
    );
    if(!rows.length)return NextResponse.json({error:'PROFILE_NOT_FOUND',message:'Your Firebase account has no EataLyft profile yet.'},{status:403});
    const selected=parsed.data.role ? rows.find(row=>canonicalRole(row.role_slug)===canonicalRole(parsed.data.role!)) : rows[0];
    if(!selected)return NextResponse.json({error:'INVALID_ROLE',message:'This role is not assigned to your account.'},{status:403});
    if(selected.status==='pending')return NextResponse.json({error:'ACCOUNT_PENDING',message:'Your account is awaiting approval.'},{status:403});
    if(selected.status==='suspended')return NextResponse.json({error:'ACCOUNT_SUSPENDED'},{status:403});
    if(selected.status==='deleted')return NextResponse.json({error:'ACCOUNT_DELETED'},{status:403});
    const role=selected.role_slug as UserRole;

    await dbExecute('UPDATE users SET last_login_at=UTC_TIMESTAMP(3) WHERE uid=?',[decoded.uid]);
    const tempId=randomUUID();
    const tempRefresh=await signRefreshToken({uid:decoded.uid,role,sessionId:tempId});
    const sessionId=await createSession({uid:decoded.uid,role,refreshToken:tempRefresh,ipAddress:ip,deviceInfo:request.headers.get('user-agent')||undefined});
    const [accessToken,refreshToken]=await Promise.all([
      signAccessToken({uid:decoded.uid,role,sessionId}),
      signRefreshToken({uid:decoded.uid,role,sessionId}),
    ]);
    await rotateRefreshToken(sessionId,refreshToken);
    let profile=selected.profile_json;
    if(typeof profile==='string'){try{profile=JSON.parse(profile);}catch{profile={};}}
    return NextResponse.json({
      accessToken,refreshToken,expiresIn:ACCESS_TTL[role],role,uid:decoded.uid,
      user:{uid:decoded.uid,email:selected.email,phone:selected.phone,fullName:selected.full_name,status:selected.status,
        role,profile:profile||{}},
    });
  }catch(error){
    const message=error instanceof Error?error.message:'LOGIN_FAILED';
    if(['INVALID_PASSWORD','EMAIL_NOT_FOUND','INVALID_LOGIN_CREDENTIALS','INVALID_CREDENTIALS'].includes(message)){
      return NextResponse.json({error:'INVALID_CREDENTIALS',message:'Invalid email or password.'},{status:401});
    }
    console.error('[/api/v2/auth/login]',message);
    return NextResponse.json({error:'LOGIN_FAILED',message:'Could not sign in. Please retry.'},{status:503});
  }
}

export function OPTIONS(){return new NextResponse(null,{status:204,headers:{Allow:'POST, OPTIONS'}});}
