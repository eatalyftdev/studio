export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';

/**
 * GET /api/auth/check-phone?phone=+237XXXXXXXXX
 * Returns { exists: boolean }
 * Used before sending OTP to block duplicate registrations server-side.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const raw = searchParams.get('phone')?.trim();

  if (!raw) {
    return NextResponse.json({ error: 'phone is required' }, { status: 400 });
  }

  // Normalise to E.164
  const phone = raw.startsWith('+') ? raw : `+237${raw.replace(/\D/g, '')}`;

  try {
    const db = getAdminFirestore();
    if (!db) {
      // Firestore unavailable — fail open so OTP can still be sent
      return NextResponse.json({ exists: false });
    }

    // Check Firestore users collection (primary)
    const usersSnap = await db
      .collection('users')
      .where('phone', '==', phone)
      .limit(1)
      .get();

    if (!usersSnap.empty) {
      return NextResponse.json({ exists: true });
    }

    // Also check profiles (Supabase-mirrored)
    const profilesSnap = await db
      .collection('profiles')
      .where('phone', '==', phone)
      .limit(1)
      .get();

    return NextResponse.json({ exists: !profilesSnap.empty });
  } catch (err: any) {
    console.error('[check-phone]', err.message);
    // Fail open — let OTP proceed, uniqueness enforced on signup
    return NextResponse.json({ exists: false });
  }
}
