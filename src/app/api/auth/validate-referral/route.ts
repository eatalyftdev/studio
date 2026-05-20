import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { getAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('code')?.trim();
  if (!raw || raw.length < 3) {
    return NextResponse.json({ valid: false });
  }

  const code = raw.toUpperCase();

  try {
    const db = getAdminFirestore();

    if (db) {
      const snap = await db.collection('promo_codes').doc(code).get();
      if (snap.exists) {
        const data = snap.data()!;
        if (data.isActive && data.type === 'creator_referral' && data.creatorId) {
          const creatorSnap = await db.collection('influencers').doc(data.creatorId).get();
          const cd = creatorSnap.data();
          const creatorName = cd?.name || cd?.handle || 'a creator';
          return NextResponse.json({ valid: true, creatorId: data.creatorId, creatorName });
        }
      }
    }

    const admin = getAdminClient();
    if (admin) {
      const { data } = await admin
        .from('influencer_profiles')
        .select('id, profiles!inner(display_name)')
        .eq('referral_code', code)
        .single();
      if (data) {
        const profile = Array.isArray(data.profiles) ? data.profiles[0] : data.profiles;
        const creatorName = (profile as any)?.display_name || 'a creator';
        return NextResponse.json({ valid: true, creatorId: data.id, creatorName });
      }
    }

    return NextResponse.json({ valid: false });
  } catch (err) {
    console.error('[validate-referral]', err);
    return NextResponse.json({ valid: false });
  }
}
