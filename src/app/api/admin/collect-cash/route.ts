import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';

/**
 * @fileOverview High-Authority Cash Collection Protocol.
 * Bypasses client rules to record manual settlements and trigger yield splits.
 */

export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

export async function POST(request: NextRequest) {
  try {
    const { type, id, collectedBy } = await request.json();

    if (!type || !id || !collectedBy) {
      return NextResponse.json({ success: false, message: 'Missing required fields.' }, { status: 400 });
    }

    const db = getDb();
    const collectionName = type === 'ride' ? 'rides' : 'parcels';
    const docRef = db.collection(collectionName).doc(id);

    await db.runTransaction(async (t) => {
        const docSnap = await t.get(docRef);
        if (!docSnap.exists) throw new Error(`${type} manifest node not found.`);
        const data = docSnap.data()!;
        
        const amount = data.fare || data.price;

        // 1. Update Manifest Node
        t.update(docRef, { paymentStatus: 'paid', paidAt: FieldValue.serverTimestamp() });

        // 2. INFLUENCER REWARD PROTOCOL (Still earns on Cash missions)
        if (data.promoId && data.discount > 0) {
            const promoSnap = await t.get(db.collection('promo_codes').doc(data.promoId));
            const promoData = promoSnap.data();

            if (promoData?.creatorId && promoData.creatorId !== 'none') {
                const influencerId = promoData.creatorId;
                const discountValue = Number(data.discount);
                const adminCommission = Math.round(discountValue * 0.35);
                const influencerYield = discountValue - adminCommission;

                const influencerRef = db.collection('influencers').doc(influencerId);
                const influencerWalletRef = db.collection('wallets').doc(influencerId);
                const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

                t.set(influencerRef, {
                    revenue: FieldValue.increment(influencerYield),
                    balance: FieldValue.increment(influencerYield),
                    lastActivity: FieldValue.serverTimestamp()
                }, { merge: true });
                t.set(influencerWalletRef, { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                t.set(adminWalletRef, { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
            }
        }

        // 3. RECORD AUDIT LEDGER
        const transactionRef = db.collection('transactions').doc();
        t.set(transactionRef, {
            id: transactionRef.id,
            userId: data.userId,
            [`${type}Id`]: id,
            amount: amount,
            method: 'cash',
            status: 'completed',
            type: 'payment',
            transactionDate: FieldValue.serverTimestamp(),
            metadata: { 
                verifiedBy: collectedBy,
                reason: "Administrative Cash Collection"
            }
        });
        
        // 4. SYNC PARTNER PAYOUT NODE
        const partnerId = data.driverId || data.agentId;
        if(partnerId) {
            const partnerWalletRef = db.collection('wallets').doc(partnerId);
            const yieldRate = type === 'ride' ? 0.8 : 0.65; // Fixed Ride split or Dynamic Logistics split
            const netYield = Math.floor(amount * yieldRate);

            t.set(partnerWalletRef, { 
                balance: FieldValue.increment(netYield), 
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });
        }
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Admin Cash Protocol Failure:", error.message);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
