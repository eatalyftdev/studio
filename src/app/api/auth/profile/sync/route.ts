import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { ensureFirebaseUserProfile } from '@/lib/auth/mariadb-users';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Syncs a verified Firebase Auth identity into the MariaDB application profile. */
export async function POST(request: NextRequest) {
  const verified = await verifyToken(request);
  if ('error' in verified) return verified.error;
  try {
    const decoded = verified.decoded;
    const profile = await ensureFirebaseUserProfile({
      uid: decoded.uid,
      email: decoded.email || null,
      phone: decoded.phone_number || null,
      fullName: (decoded as any).name || null,
      emailVerified: decoded.email_verified === true,
      phoneVerified: Boolean(decoded.phone_number),
    });
    return NextResponse.json({ success:true, profile });
  } catch (error) {
    console.error('[auth/profile/sync]',error);
    return NextResponse.json({ error:'PROFILE_SYNC_FAILED' },{status:503});
  }
}
