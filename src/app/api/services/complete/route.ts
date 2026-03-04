import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

/**
 * @fileOverview Universal Mission Finalization Node (Cross-Vertical Authority).
 * Handles manifest termination and multi-role financial settlement via Admin SDK.
 * Supports Food, Parcel, Handyman, Nanny, Bus, and Hotel verticals.
 */
export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();

  if (!db || !auth) {
      return NextResponse.json({ error: 'SYSTEM_OFFLINE', message: 'The authority hub is currently inaccessible.' }, { status: 503 });
  }

  try {
    const authHeader = request.headers.get('Authorization');
    const token = authHeader?.split('Bearer ')[1];
    
    if (!token) {
        return NextResponse.json({ error: 'UNAUTHORIZED', message: 'Missing protocol credentials.' }, { status: 401 });
    }

    const decodedToken = await auth.verifyIdToken(token);
    const partnerId = decodedToken.uid;

    const { serviceId, type } = await request.json();

    if (!serviceId || !type) {
      return NextResponse.json({ error: "Missing completion parameters." }, { status: 400 });
    }

    const collectionMap: Record<string, string> = {
        food: 'food_orders',
        parcel: 'parcels',
        handyman: 'handyman_jobs',
        nanny: 'nanny_jobs',
        bus: 'bus',
        hotel: 'hotel_bookings'
    };

    const serviceRef = db.collection(collectionMap[type] || 'missions').doc(serviceId);
    
    // Fetch Global Yield Config (Standard: 65% for logistics/services)
    const configSnap = await db.doc('system/settings/parcels/config').get();
    const standardYieldPercent = configSnap.exists ? (configSnap.data()?.agentYieldPercent || 65) : 65;
    const standardYieldRate = standardYieldPercent / 100;

    const result = await db.runTransaction(async (tx) => {
        const sSnap = await tx.get(serviceRef);
        if (!sSnap.exists) throw new Error("Manifest node not found.");
        
        const sData = sSnap.data()!;
        const totalFare = Number(sData.totalAmount || sData.price || sData.totalCost || sData.estimatedCost || 0);
        const discountAmount = Number(sData.discountAmount || sData.discount || 0);

        // 1. ATOMIC CUSTOMER SETTLEMENT (If not paid)
        if (sData.paymentStatus !== 'paid' && sData.paymentMethod === 'wallet') {
            const customerWalletRef = db.collection('wallets').doc(sData.userId);
            const customerWalletSnap = await tx.get(customerWalletRef);
            const balance = customerWalletSnap.data()?.balance || 0;

            if (balance < totalFare) {
                return { 
                    success: false, 
                    error: 'PAYMENT_REQUIRED', 
                    message: 'Insufficient user wallet balance.', 
                    outstanding: totalFare 
                };
            }

            tx.update(customerWalletRef, { 
                balance: FieldValue.increment(-totalFare), 
                updatedAt: FieldValue.serverTimestamp() 
            });
            tx.update(db.collection('users').doc(sData.userId), { 
                'wallet.balance': FieldValue.increment(-totalFare) 
            });
            tx.update(serviceRef, { paymentStatus: 'paid' });
        }

        // 2. CALCULATE ROLE-SPECIFIC YIELDS
        let mainPartnerYield = 0;
        let secondaryPartnerYield = 0;
        let mainPartnerRef = null;
        let secondaryPartnerRef = null;

        switch (type) {
            case 'food':
                const menuSubtotal = sData.items?.reduce((acc: number, item: any) => acc + (item.price * (item.quantity || 1)), 0) || 0;
                const deliveryPortion = totalFare - menuSubtotal;
                secondaryPartnerYield = menuSubtotal; // Vendor gets full menu price
                mainPartnerYield = Math.floor(deliveryPortion * standardYieldRate); // Agent gets delivery cut
                
                mainPartnerRef = db.collection('agents').doc(sData.agentId);
                if (sData.vendorId) secondaryPartnerRef = db.collection('wallets').doc(sData.vendorId);
                break;

            case 'parcel':
                mainPartnerYield = Math.floor(totalFare * standardYieldRate);
                mainPartnerRef = db.collection('agents').doc(sData.agentId);
                break;

            case 'handyman':
                mainPartnerYield = Math.floor(totalFare * standardYieldRate);
                mainPartnerRef = db.collection('handymen').doc(sData.handymanId);
                break;

            case 'nanny':
                mainPartnerYield = Math.floor(totalFare * standardYieldRate);
                mainPartnerRef = db.collection('nannies').doc(sData.nannyId);
                break;

            case 'bus':
                mainPartnerYield = Math.floor(totalFare * 0.92); // Agencies get 92%
                if (sData.agencyId) mainPartnerRef = db.collection('wallets').doc(sData.agencyId);
                break;

            case 'hotel':
                mainPartnerYield = Math.floor(totalFare * 0.90); // Hotels get 90%
                if (sData.hotelId) mainPartnerRef = db.collection('wallets').doc(sData.hotelId);
                break;
        }

        // 3. INFLUENCER REWARD PROTOCOL (65% Influencer / 35% Admin of discount)
        if (sData.promoId && discountAmount > 0) {
            const promoSnap = await tx.get(db.collection('promo_codes').doc(sData.promoId));
            const promo = promoSnap.data();

            if (promo?.creatorId && promo.creatorId !== 'none') {
                const influencerId = promo.creatorId;
                const adminCommission = Math.round(discountAmount * 0.35);
                const influencerYield = discountAmount - adminCommission;

                const influencerRef = db.collection('influencers').doc(influencerId);
                const influencerWalletRef = db.collection('wallets').doc(influencerId);
                const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

                tx.set(influencerRef, {
                    revenue: FieldValue.increment(influencerYield),
                    balance: FieldValue.increment(influencerYield),
                    lastActivity: FieldValue.serverTimestamp()
                }, { merge: true });
                tx.set(influencerWalletRef, { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                tx.set(adminWalletRef, { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                
                // Record Reward Split in Ledger
                const rewardTxRef = db.collection('transactions').doc();
                tx.set(rewardTxRef, {
                    id: rewardTxRef.id,
                    type: 'promo_reward_split',
                    influencerId,
                    discountAmount,
                    influencerYield,
                    adminCommission,
                    promoId: sData.promoId,
                    transactionDate: FieldValue.serverTimestamp(),
                    status: 'completed'
                });
            }
        }

        // 4. COMMIT YIELDS TO PARTNER WALLETS
        if (mainPartnerRef) {
            const partnerWalletRef = db.collection('wallets').doc(mainPartnerRef.id);
            tx.set(partnerWalletRef, { 
                balance: FieldValue.increment(mainPartnerYield), 
                updatedAt: FieldValue.serverTimestamp()
            }, { merge: true });
            
            // Release Partner Availability
            tx.update(mainPartnerRef, {
                availability: 'available',
                currentJobId: null,
                updatedAt: FieldValue.serverTimestamp()
            });
        }

        if (secondaryPartnerRef) {
            tx.set(secondaryPartnerRef, { 
                balance: FieldValue.increment(secondaryPartnerYield), 
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });
        }

        // 5. UPDATE MISSION MANIFEST
        tx.update(serviceRef, {
            status: type === 'food' || type === 'parcel' ? 'delivered' : 'completed',
            completedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
            paymentStatus: 'paid'
        });

        // 6. RECORD GLOBAL AUDIT LEDGER
        const transactionRef = db.collection('transactions').doc();
        tx.set(transactionRef, {
            id: transactionRef.id,
            userId: sData.userId,
            partnerId: partnerId,
            amount: totalFare,
            type: 'payment',
            status: 'completed',
            serviceType: type.toUpperCase(),
            method: sData.paymentMethod || 'wallet',
            details: `${type.toUpperCase()} Mission Finality: #${serviceId.substring(0,6)}`,
            transactionDate: FieldValue.serverTimestamp()
        });

        return { success: true, yield: mainPartnerYield, totalFare };
    });

    if (result.error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });
    return NextResponse.json(result);

  } catch (error: any) {
    console.error("[Service Authority] Settlement Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
