/**
 * Firebase Authentication signup + MariaDB profile provisioning.
 * Passwords are submitted only to Firebase Identity Toolkit; this API never
 * hashes or stores credentials in the application database.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { isValidRole } from '@/lib/auth/collections';
import type { UserRole } from '@/lib/auth/types';
import { ACCESS_TTL } from '@/lib/auth/types';
import { passwordSchema } from '@/lib/auth/password';
import { adminAuth } from '@/lib/firebase/admin';
import { ensureFirebaseUserProfile } from '@/lib/auth/mariadb-users';
import { createSession, rotateRefreshToken } from '@/lib/auth/session-store';
import { signAccessToken, signRefreshToken } from '@/lib/auth/jwt-tokens';
import { getClientIp, serverRateLimit, rateLimitResponse, handleCors } from '@/lib/api-auth';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const BodySchema=z.object({
  role:z.string(),
  fullName:z.string().min(2).max(120),
  email:z.string().email(),
  phone:z.string().min(8).max(20),
  password:passwordSchema,
  licenseNumber:z.string().optional(),
  vehicleDetails:z.record(z.string(),z.unknown()).optional(),
  vehicleType:z.enum(['bike','car','foot']).optional(),
  skills:z.array(z.string()).optional(),
});

async function firebaseEmailSignup(email:string,password:string) {
  const apiKey=process.env.FIREBASE_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if(!apiKey)throw new Error('FIREBASE_API_KEY_NOT_CONFIGURED');
  const response=await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({email,password,returnSecureToken:true}),
  });
  const payload=await response.json();
  if(!response.ok) {
    const code=payload?.error?.message || 'FIREBASE_SIGNUP_FAILED';
    if(code==='EMAIL_EXISTS')throw new Error('EMAIL_TAKEN');
    throw new Error(code);
  }
  return payload as {localId:string;idToken:string;email:string;refreshToken:string};
}

export async function POST(request:NextRequest) {
  const preflight=handleCors(request); if(preflight)return preflight;
  const ip=getClientIp(request);
  const limit=serverRateLimit(ip,'/api/v2/auth/signup',8,60_000);
  if(!limit.allowed)return rateLimitResponse(limit.resetAt);

  let body:unknown;
  try{body=await request.json();}catch{return NextResponse.json({error:'INVALID_JSON'},{status:400});}
  const parsed=BodySchema.safeParse(body);
  if(!parsed.success)return NextResponse.json({error:'VALIDATION_ERROR',issues:parsed.error.issues},{status:400});
  const data=parsed.data;
  if(!isValidRole(data.role) || data.role==='admin') {
    return NextResponse.json({error:'INVALID_ROLE',message:'This role cannot be self-assigned.'},{status:400});
  }
  const role=data.role as UserRole;
  let firebaseUser:{localId:string;idToken:string;email:string;refreshToken:string}|null=null;
  let profileCreated=false;
  try{
    firebaseUser=await firebaseEmailSignup(data.email.trim().toLowerCase(),data.password);
    const decoded=await adminAuth.verifyIdToken(firebaseUser.idToken);
    if(decoded.uid!==firebaseUser.localId)throw new Error('FIREBASE_UID_MISMATCH');

    await ensureFirebaseUserProfile({
      uid:decoded.uid,email:decoded.email || data.email,phone:data.phone,fullName:data.fullName,
      role,emailVerified:decoded.email_verified===true,
      profile:{
        licenseNumber:data.licenseNumber || null,
        vehicleDetails:data.vehicleDetails || null,
        vehicleType:data.vehicleType || null,
        skills:data.skills || [],
      },
    });
    profileCreated=true;

    const tempId=randomUUID();
    const tempRefresh=await signRefreshToken({uid:decoded.uid,role,sessionId:tempId});
    const sessionId=await createSession({
      uid:decoded.uid,role,refreshToken:tempRefresh,ipAddress:ip,
      deviceInfo:request.headers.get('user-agent') || undefined,
    });
    const [accessToken,refreshToken]=await Promise.all([
      signAccessToken({uid:decoded.uid,role,sessionId}),
      signRefreshToken({uid:decoded.uid,role,sessionId}),
    ]);
    await rotateRefreshToken(sessionId,refreshToken);
    return NextResponse.json({accessToken,refreshToken,expiresIn:ACCESS_TTL[role],role,uid:decoded.uid}, {status:201});
  }catch(error){
    const message=error instanceof Error?error.message:'SIGNUP_FAILED';
    if(firebaseUser && !profileCreated) {
      await adminAuth.deleteUser(firebaseUser.localId).catch(()=>undefined);
    }
    if(message==='EMAIL_TAKEN')return NextResponse.json({error:'EMAIL_TAKEN',message:'An account with this email already exists.'},{status:409});
    if((error as any)?.code==='ER_DUP_ENTRY' || message==='PHONE_EXISTS')return NextResponse.json({error:'PHONE_TAKEN'},{status:409});
    console.error('[/api/v2/auth/signup]',message);
    return NextResponse.json({error:'SIGNUP_FAILED',message:'Could not create your account. Please retry.'},{status:503});
  }
}

export function OPTIONS(){return new NextResponse(null,{status:204,headers:{Allow:'POST, OPTIONS'}});}
