import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

/**
 * @fileOverview Mission Finalization Node (Agent Authority).
 * Handles manifest termination and partner financial settlement via Admin SDK.
 * Supports Food, Parcel, Handyman, and Nanny verticals.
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
        nanny: 'nanny_jobs'
    };

    const serviceRef = db.collection(collectionMap[type] || 'missions').doc(serviceId);
    
    // Fetch Dynamic Commission Split
    const configSnap = await db.doc('system/settings/parcels/config').get();
    const yieldPercent = configSnap.exists ? (configSnap.data()?.agentYieldPercent || 65) : 65;
    const yieldRate = yieldPercent / 100;

    const result = await db.runTransaction(async (tx) => {
        const sSnap = await tx.get(serviceRef);
        if (!sSnap.exists) throw new Error("Manifest node not found.");
        
        const sData = sSnap.data()!;
        // Security check based on role
        const manifestPartnerId = sData.agentId || sData.handymanId || sData.nannyId;
        if (manifestPartnerId !== partnerId) {
            throw new Error("Authorization Violation: Manifest identity mismatch.");
        }

        const totalFare = Number(sData.price || sData.totalAmount || sData.totalCost || sData.estimatedCost || 0);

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

        // 2. PARTNER YIELD CALCULATION
        let mainPartnerYield = 0;
        let secondaryPartnerYield = 0;

        if (type === 'food') {
            const menuSubtotal = sData.items?.reduce((acc: number, item: any) => acc + (item.price * (item.quantity || 1)), 0) || 0;
            const deliveryPortion = totalFare - menuSubtotal;
            secondaryPartnerYield = menuSubtotal; // Vendor gets menu cost
            mainPartnerYield = Math.floor(deliveryPortion * yieldRate); // Agent gets delivery split

            if (sData.vendorId) {
                const vendorWalletRef = db.collection('wallets').doc(sData.vendorId);
                tx.set(vendorWalletRef, { balance: FieldValue.increment(secondaryPartnerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
            }
        } else {
            // For Parcels, Handymen, Nannies - apply standard yield to total
            mainPartnerYield = Math.floor(totalFare * yieldRate);
        }

        // 3. PROMO INFLUENCER REWARD PROTOCOL (65% Influencer / 35% Admin of applied discount)
        if (sData.promoId && sData.discount > 0) {
            const promoSnap = await tx.get(db.collection('promo_codes').doc(sData.promoId));
            const promo = promoSnap.data();

            if (promo?.creatorId && promo.creatorId !== 'none') {
                const influencerId = promo.creatorId;
                const discountValue = Number(sData.discount);
                const adminCommission = Math.round(discountValue * 0.35);
                const influencerYield = discountValue - adminCommission;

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
            }
        }

        // 4. UPDATE MISSION STATE
        tx.update(serviceRef, {
            status: 'delivered',
            completedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
            paymentStatus: 'paid'
        });

        // 5. CREDIT PARTNER WALLET
        const partnerWalletRef = db.collection('wallets').doc(partnerId);
        tx.set(partnerWalletRef, { 
            balance: FieldValue.increment(mainPartnerYield), 
            updatedAt: FieldValue.serverTimestamp()
        }, { merge: true });

        // 6. RELEASE PARTNER GRID NODE
        const partnerCollection = type === 'handyman' ? 'handymen' : (type === 'nanny' ? 'nannies' : 'agents');
        const partnerRef = db.collection(partnerCollection).doc(partnerId);
        tx.update(partnerRef, {
            availability: 'available',
            currentJobId: null,
            updatedAt: FieldValue.serverTimestamp()
        });

        // 7. RECORD LEDGER ENTRIES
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
            details: `${type.toUpperCase()} Mission: #${serviceId.substring(0,6)}`,
            transactionDate: FieldValue.serverTimestamp()
        });

        return { success: true, mainPartnerYield, secondaryPartnerYield, totalFare };
    });

    if (result.error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });
    return NextResponse.json(result);

  } catch (error: any) {
    console.error("[Service Authority] Settlement Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
