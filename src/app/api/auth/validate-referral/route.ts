import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('code')?.trim();
  if (!raw || raw.length < 3) {
    return NextResponse.json({ valid: false });
  }

  const code = raw.toUpperCase();

  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ valid: false });

    // 1. Check promo_codes collection
    const promoSnap = await db.collection('promo_codes').doc(code).get();
    if (promoSnap.exists) {
      const data = promoSnap.data()!;
      if (data.isActive && data.type === 'creator_referral' && data.creatorId) {
        const creatorSnap = await db.collection('influencers').doc(data.creatorId).get();
        const cd = creatorSnap.data();
        return NextResponse.json({
          valid:      true,
          creatorId:  data.creatorId,
          creatorName: cd?.name || cd?.handle || 'a creator',
        });
      }
    }

    // 2. Check influencers collection by referralCode field
    const influencerSnap = await db
      .collection('influencers')
      .where('referralCode', '==', code)
      .limit(1)
      .get();
    if (!influencerSnap.empty) {
      const doc = influencerSnap.docs[0];
      const data = doc.data();
      return NextResponse.json({
        valid:      true,
        creatorId:  doc.id,
        creatorName: data.name || data.handle || 'a creator',
      });
    }

    // 3. Check creators collection
    const creatorSnap = await db
      .collection('creators')
      .where('referralCode', '==', code)
      .limit(1)
      .get();
    if (!creatorSnap.empty) {
      const doc = creatorSnap.docs[0];
      const data = doc.data();
      return NextResponse.json({
        valid:      true,
        creatorId:  doc.id,
        creatorName: data.name || data.handle || 'a creator',
      });
    }

    return NextResponse.json({ valid: false });
  } catch (err) {
    console.error('[validate-referral]', err);
    return NextResponse.json({ valid: false });
  }
}
