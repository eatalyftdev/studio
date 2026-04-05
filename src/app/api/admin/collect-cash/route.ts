export const runtime = "nodejs";
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { requireAdmin } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

/**
 * @fileOverview High-Authority Cash Collection Protocol.
 * Bypasses client rules to record manual settlements and trigger yield splits.
 * Synchronized with the EataSync Atomic Multi-Split ratios.
 */

export const dynamic = 'force-dynamic';

const ADMIN_UID = process.env.ADMIN_UID || '';

export async function POST(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if ('error' in authResult) return authResult.error;

  const { uid } = authResult;

  try {
    const { type, id, collectedBy } = await request.json();

    if (!type || !id || !collectedBy) {
      return NextResponse.json({ success: false, message: 'Missing required fields.' }, { status: 400 });
    }

    const db = getDb();
    if (!db) return NextResponse.json({ success: false, message: 'Database node offline.' }, { status: 503 });

    const collectionMap: Record<string, string> = {
        ride: 'rides', food: 'food_orders', parcel: 'parcels',
        handyman: 'handyman_jobs', nanny: 'nanny_jobs', bus: 'bus', hotel: 'hotel_bookings'
    };

    const collectionName = collectionMap[type.toLowerCase()] || type;
    const docRef = db.collection(collectionName).doc(id);

    await db.runTransaction(async (t) => {
        // --- 1. ATOMIC READS (Must happen before writes) ---
        const docSnap = await t.get(docRef);
        if (!docSnap.exists) throw new Error(`${type} manifest node not found.`);
        const data = docSnap.data()!;
        
        const promoRef = data.promoId ? db.collection('promo_codes').doc(data.promoId) : null;
        const promoSnap = promoRef ? await t.get(promoRef) : null;

        // --- 2. ATOMIC WRITES ---
        const totalAmount = Number(data.fare || data.price || data.totalAmount || data.totalCost || data.estimatedCost || 0);
        const discountAmount = Number(data.discount || data.discountAmount || 0);

        // A. Update Manifest Node
        t.update(docRef, { paymentStatus: 'paid', paidAt: FieldValue.serverTimestamp() });

        // B. INFLUENCER REWARD PROTOCOL (65% Influencer / 35% Admin of discount)
        if (promoSnap?.exists) {
            const promoData = promoSnap.data();
            if (promoData?.creatorId && promoData.creatorId !== 'none') {
                const influencerId = promoData.creatorId;
                const adminCommission = Math.round(discountAmount * 0.35);
                const influencerYield = discountAmount - adminCommission;

                const influencerRef = db.collection('influencers').doc(influencerId);
                const influencerWalletRef = db.collection('wallets').doc(influencerId);
                const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

                t.update(influencerRef, {
                    revenue: FieldValue.increment(influencerYield),
                    balance: FieldValue.increment(influencerYield),
                    promoCodesUsed: FieldValue.increment(1),
                    lastActivity: FieldValue.serverTimestamp()
                });
                
                t.set(influencerWalletRef, { 
                    balance: FieldValue.increment(influencerYield), 
                    updatedAt: FieldValue.serverTimestamp() 
                }, { merge: true });
                
                t.set(adminWalletRef, { 
                    balance: FieldValue.increment(adminCommission), 
                    updatedAt: FieldValue.serverTimestamp() 
                }, { merge: true });
                
                // Record Split in Ledger
                const rewardTxRef = db.collection('transactions').doc();
                t.set(rewardTxRef, {
                    id: rewardTxRef.id,
                    userId: data.userId,
                    influencerId,
                    type: 'promo_reward_split',
                    amount: influencerYield,
                    discountAmount,
                    promoId: data.promoId,
                    transactionDate: FieldValue.serverTimestamp(),
                    status: 'completed'
                });
            }
        }

        // C. RECORD AUDIT LEDGER
        const transactionRef = db.collection('transactions').doc();
        t.set(transactionRef, {
            id: transactionRef.id,
            userId: data.userId,
            [`${type}Id`]: id,
            amount: totalAmount,
            method: 'cash',
            status: 'completed',
            type: 'payment',
            serviceType: type.toUpperCase(),
            transactionDate: FieldValue.serverTimestamp(),
            metadata: { verifiedBy: collectedBy, reason: "Administrative Cash Collection" }
        });
        
        // D. SYNC PARTNER YIELD (Atomic Multi-Split Ratios)
        const partnerId = data.driverId || data.agentId || data.handymanId || data.nannyId || data.vendorId || data.hotelId || data.agencyId;
        if(partnerId) {
            const partnerWalletRef = db.collection('wallets').doc(partnerId);
            
            let netYield = 0;
            if (type === 'ride') netYield = Math.floor(totalAmount * 0.75); // 75% Pilot
            else if (type === 'parcel') netYield = Math.floor(totalAmount * 0.75); // 75% Agent
            else if (type === 'handyman' || type === 'nanny') netYield = Math.floor(totalAmount * 0.95); // 95% Pro
            else if (type === 'bus' || type === 'hotel') netYield = totalAmount; // 100%
            else if (type === 'food') {
                const menuSubtotal = data.items?.reduce((acc: number, item: any) => acc + (item.price * (item.quantity || 1)), 0) || 0;
                const deliveryPortion = totalAmount - menuSubtotal;
                
                // Credit Vendor 100% Menu
                if (data.vendorId) {
                    const vWallet = db.collection('wallets').doc(data.vendorId);
                    t.set(vWallet, { balance: FieldValue.increment(menuSubtotal), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                }
                // Credit Agent 75% Delivery
                netYield = Math.floor(deliveryPortion * 0.75);
            }

            if (netYield > 0) {
                t.set(partnerWalletRef, { 
                    balance: FieldValue.increment(netYield), 
                    updatedAt: FieldValue.serverTimestamp() 
                }, { merge: true });
            }
        }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('[CollectCash] Transaction failed', { route: '/api/admin/collect-cash', userId: uid, extra: { error: (error as Error).message } });
    return NextResponse.json({ success: false, message: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
