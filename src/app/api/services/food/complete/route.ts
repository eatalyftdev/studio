import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

/**
 * @fileOverview Food Mission Completion Node.
 * Hardened to include 100% Vendor Menu Price settlement and 75% Agent yield.
 */
export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();

  if (!db || !auth) return NextResponse.json({ error: 'SYSTEM_OFFLINE' }, { status: 503 });

  try {
    const { orderId } = await request.json();
    if (!orderId) return NextResponse.json({ error: "Missing orderId." }, { status: 400 });

    const orderRef = db.collection('food_orders').doc(orderId);
    
    const result = await db.runTransaction(async (tx) => {
        // --- 1. ATOMIC READS ---
        const oSnap = await tx.get(orderRef);
        if (!oSnap.exists) throw new Error("Order not found.");
        const oData = oSnap.data()!;

        if (oData.status === 'delivered') return { success: true };

        const userWalletRef = db.collection('wallets').doc(oData.userId);
        const promoRef = oData.promoId ? db.collection('promo_codes').doc(oData.promoId) : null;
        
        const [walletSnap, promoSnap] = await Promise.all([
            tx.get(userWalletRef),
            promoRef ? tx.get(promoRef) : Promise.resolve(null)
        ]);

        const items = oData.items || [];
        const menuSubtotal = items.reduce((acc: number, item: any) => acc + (Number(item.price) * (item.quantity || 1)), 0);
        const deliveryFee = Number(oData.deliveryFee || 0);
        const totalAmount = Number(oData.totalAmount || 0);
        const discountValue = Number(oData.discountAmount || 0);

        // --- 2. ATOMIC WRITES ---

        // A. User Payment (If applicable)
        if (oData.paymentStatus !== 'paid' && oData.paymentMethod === 'wallet') {
            const balance = walletSnap.data()?.balance || 0;
            if (balance < totalAmount) return { success: false, error: 'PAYMENT_REQUIRED' };
            tx.update(userWalletRef, { balance: FieldValue.increment(-totalAmount), updatedAt: FieldValue.serverTimestamp() });
            tx.update(db.collection('users').doc(oData.userId), { 'wallet.balance': FieldValue.increment(-totalAmount) });
        }

        // B. Credit Vendor (100% of Menu Price)
        if (oData.vendorId) {
            const vendorWalletRef = db.collection('wallets').doc(oData.vendorId);
            tx.set(vendorWalletRef, { 
                balance: FieldValue.increment(menuSubtotal), 
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });
        }

        // C. Credit Agent (75% of Delivery Fee)
        if (oData.agentId) {
            const agentWalletRef = db.collection('wallets').doc(oData.agentId);
            const agentYield = Math.floor(deliveryFee * 0.75);
            
            tx.set(agentWalletRef, { 
                balance: FieldValue.increment(agentYield), 
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });

            tx.update(db.collection('agents').doc(oData.agentId), {
                availability: 'available',
                currentJobId: null,
                updatedAt: FieldValue.serverTimestamp()
            });
        }

        // D. Credit Influencer (65% of Discount)
        const promo = promoSnap?.data();
        if (promo?.creatorId && promo.creatorId !== 'none' && discountValue > 0) {
            const yieldAmt = Math.round(discountValue * 0.65);
            tx.set(db.collection('wallets').doc(promo.creatorId), { balance: FieldValue.increment(yieldAmt), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
            tx.set(db.collection('wallets').doc(ADMIN_UID), { balance: FieldValue.increment(discountValue - yieldAmt), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        }

        tx.update(orderRef, {
            status: 'delivered',
            paymentStatus: 'paid',
            completedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp()
        });

        return { success: true };
    });

    if (result.error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });
    return NextResponse.json(result);

  } catch (error: any) {
    console.error("[Food API] Complete Node Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
