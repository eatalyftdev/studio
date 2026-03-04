import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

/**
 * @fileOverview Universal Mission Finalization Node (Cross-Vertical Authority).
 * Implements Atomic Multi-Split ratios for all partners and influencers.
 * Enforces the "All Reads before All Writes" Firestore transaction standard.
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
    
    if (!token) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

    const decodedToken = await auth.verifyIdToken(token).catch(() => null);
    if (!decodedToken) return NextResponse.json({ error: 'INVALID_TOKEN' }, { status: 401 });

    const { serviceId, type } = await request.json();
    if (!serviceId || !type) return NextResponse.json({ error: "Missing parameters." }, { status: 400 });

    const collectionMap: Record<string, string> = {
        food: 'food_orders', 
        parcel: 'parcels', 
        handyman: 'handyman_jobs',
        nanny: 'nanny_jobs', 
        bus: 'bus', 
        hotel: 'hotel_bookings'
    };

    const serviceRef = db.collection(collectionMap[type] || 'missions').doc(serviceId);
    
    const result = await db.runTransaction(async (tx) => {
        // --- 1. ATOMIC READS (Must happen first) ---
        const sSnap = await tx.get(serviceRef);
        if (!sSnap.exists) throw new Error("Manifest node not found.");
        const sData = sSnap.data()!;

        if (sData.status === 'delivered' || sData.status === 'completed') {
            return { success: true, message: "Already settled." };
        }

        const customerWalletRef = db.collection('wallets').doc(sData.userId);
        const promoRef = sData.promoId ? db.collection('promo_codes').doc(sData.promoId) : null;
        
        const [customerWalletSnap, promoSnap] = await Promise.all([
            tx.get(customerWalletRef),
            promoRef ? tx.get(promoRef) : Promise.resolve(null)
        ]);

        const totalFare = Number(sData.totalAmount || sData.price || sData.totalCost || sData.estimatedCost || 0);
        const discountAmount = Number(sData.discountAmount || sData.discount || 0);

        // --- 2. LOGIC & CALCULATIONS ---
        let mainPartnerYield = 0;
        let secondaryPartnerYield = 0;
        let mainPartnerRef = null;
        let secondaryPartnerRef = null;

        switch (type) {
            case 'food':
                // Vendor gets 100% of Menu Subtotal
                const items = sData.items || [];
                const menuSubtotal = items.reduce((acc: number, item: any) => acc + (Number(item.price) * (item.quantity || 1)), 0);
                const deliveryFee = Number(sData.deliveryFee || 0);
                
                secondaryPartnerYield = menuSubtotal; 
                mainPartnerYield = Math.floor(deliveryFee * 0.75); // 75% Agent
                
                if (sData.agentId) mainPartnerRef = db.collection('agents').doc(sData.agentId);
                if (sData.vendorId) secondaryPartnerRef = db.collection('wallets').doc(sData.vendorId);
                break;
            case 'parcel':
                mainPartnerYield = Math.floor(totalFare * 0.75); // 75% Agent
                if (sData.agentId) mainPartnerRef = db.collection('agents').doc(sData.agentId);
                break;
            case 'handyman':
            case 'nanny':
                mainPartnerYield = Math.floor(totalFare * 0.95); // 95% Pro
                const proId = sData.handymanId || sData.nannyId;
                if (proId) mainPartnerRef = db.collection(type === 'handyman' ? 'handymen' : 'nannies').doc(proId);
                break;
            case 'bus':
                mainPartnerYield = totalFare; // 100% Agency
                if (sData.agencyId) mainPartnerRef = db.collection('wallets').doc(sData.agencyId);
                break;
            case 'hotel':
                mainPartnerYield = totalFare; // 100% Hotel
                if (sData.hotelId) mainPartnerRef = db.collection('wallets').doc(sData.hotelId);
                break;
        }

        // --- 3. ATOMIC WRITES ---

        // A. Customer Wallet Deduction (If applicable)
        if (sData.paymentStatus !== 'paid' && sData.paymentMethod === 'wallet') {
            const balance = customerWalletSnap.data()?.balance || 0;
            if (balance < totalFare) {
                return { success: false, error: 'PAYMENT_REQUIRED', outstanding: totalFare };
            }
            tx.update(customerWalletRef, { 
                balance: FieldValue.increment(-totalFare), 
                updatedAt: FieldValue.serverTimestamp() 
            });
            tx.update(db.collection('users').doc(sData.userId), { 
                'wallet.balance': FieldValue.increment(-totalFare) 
            });
        }

        // B. Credit Influencer (65% of Discount)
        const promo = promoSnap?.data();
        if (promo?.creatorId && promo.creatorId !== 'none' && discountAmount > 0) {
            const influencerId = promo.creatorId;
            const adminCommission = Math.round(discountAmount * 0.35);
            const influencerYield = discountAmount - adminCommission;

            const influencerRef = db.collection('influencers').doc(influencerId);
            const influencerWalletRef = db.collection('wallets').doc(influencerId);
            const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

            tx.update(influencerRef, { 
                revenue: FieldValue.increment(influencerYield), 
                balance: FieldValue.increment(influencerYield), 
                promoCodesUsed: FieldValue.increment(1),
                lastActivity: FieldValue.serverTimestamp() 
            });
            tx.set(influencerWalletRef, { 
                balance: FieldValue.increment(influencerYield), 
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });
            tx.set(adminWalletRef, { 
                balance: FieldValue.increment(adminCommission), 
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });
        }

        // C. Credit Main Partner (Agent/Pro/Agency)
        if (mainPartnerRef) {
            const partnerWalletRef = db.collection('wallets').doc(mainPartnerRef.id);
            tx.set(partnerWalletRef, { 
                balance: FieldValue.increment(mainPartnerYield), 
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });
            
            // Release Partner from Job
            tx.update(mainPartnerRef, { 
                availability: 'available', 
                currentJobId: null, 
                jobsCompleted: FieldValue.increment(1), 
                updatedAt: FieldValue.serverTimestamp() 
            });
        }

        // D. Credit Secondary Partner (Vendor - 100% Menu Price)
        if (secondaryPartnerRef) {
            tx.set(secondaryPartnerRef, { 
                balance: FieldValue.increment(secondaryPartnerYield), 
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });
        }

        // E. Finalize Manifest
        tx.update(serviceRef, { 
            status: type === 'food' || type === 'parcel' ? 'delivered' : 'completed', 
            completedAt: FieldValue.serverTimestamp(), 
            updatedAt: FieldValue.serverTimestamp(), 
            paymentStatus: 'paid' 
        });

        return { success: true, yield: mainPartnerYield, secondaryYield: secondaryPartnerYield, totalFare };
    });

    if (result.error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });
    return NextResponse.json(result);

  } catch (error: any) {
    console.error("[Service Authority] Settlement Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
