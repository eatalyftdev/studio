import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { ensureFirebaseUserProfile } from '@/lib/auth/mariadb-users';

export const runtime='nodejs';
export const dynamic='force-dynamic';

/** Syncs an authenticated Firebase identity into MariaDB before app access is granted. */
export async function POST(request:NextRequest) {
  const header=request.headers.get('authorization')||'';
  const token=header.startsWith('Bearer ')?header.slice(7).trim():'';
  if(!token)return NextResponse.json({error:'UNAUTHORIZED'},{status:401});
  try{
    const decoded=await adminAuth.verifyIdToken(token);
    const profile=await ensureFirebaseUserProfile({
      uid:decoded.uid,email:decoded.email||null,phone:decoded.phone_number||null,
      fullName:(decoded as any).name||null,role:'rider',
      emailVerified:decoded.email_verified===true,phoneVerified:Boolean(decoded.phone_number),
    });
    return NextResponse.json({success:true,profile});
  }catch(error){
    console.error('[auth/profile/sync]',error);
    return NextResponse.json({error:'PROFILE_SYNC_FAILED'},{status:503});
  }
}
