import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb, getRtdb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

/**
 * Hardened MeSomb Webhook Handler (Enterprise Admin SDK).
 * Bypasses Firestore security rules to atomically activate missions and settle funds.
 */

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    
    const status = data.status || (data.success ? 'SUCCESS' : 'FAILED');
    const amount = Number(data.amount);
    const trxID = data.trxID || data.id;

    if (!trxID) return NextResponse.json({ success: false, message: "Invalid ID" });

    const db = getDb();
    const rtdb = getRtdb();
    
    const transactionRef = db.collection('transactions').doc(trxID);
    const transactionDoc = await transactionRef.get();

    if (!transactionDoc.exists) {
        console.error(`Webhook: No matching record found for ${trxID}`);
        return NextResponse.json({ success: true, message: "Orphan handled" });
    }

    const txData = transactionDoc.data()!;
    const { userId, rideId, parcelId, orderId, tripId, seats, promoId, vendorId, cart } = txData;

    await db.runTransaction(async (t) => {
        t.update(transactionRef, { 
            status: status === 'SUCCESS' ? 'completed' : 'failed', 
            updatedAt: FieldValue.serverTimestamp()
        });

        if (status === 'SUCCESS') {
            const walletRef = db.collection('wallets').doc(userId);
            const userRef = db.collection('users').doc(userId);

            // Handle Top-Up (No mission IDs)
            if (!rideId && !parcelId && !orderId && !tripId) {
                t.set(walletRef, { 
                    balance: FieldValue.increment(amount),
                    updatedAt: FieldValue.serverTimestamp() 
                }, { merge: true });

                t.set(userRef, { 'wallet.balance': FieldValue.increment(amount) }, { merge: true });
            }

            // Handle Promo Usage
            if (promoId) {
                const promoRef = db.collection('promo_codes').doc(promoId);
                t.update(promoRef, { usedCount: FieldValue.increment(1) });

                const usageRef = db.collection('promo_usage').doc(`${promoId}_${userId}`);
                t.set(usageRef, {
                    promoId: promoId,
                    userId,
                    usedCount: FieldValue.increment(1),
                    lastUsedAt: FieldValue.serverTimestamp()
                }, { merge: true });
            }

            // Activate Mission Specific Nodes
            if (rideId) {
                const rideRef = db.collection('rides').doc(rideId);
                t.update(rideRef, { status: 'searching', paymentStatus: 'paid', paymentMethod: 'momo', publicToDrivers: true });
                const rideSnap = await rideRef.get();
                if (rideSnap.exists) {
                    await rtdb.ref(`pending_rides/${rideId}`).set({ ...rideSnap.data(), status: 'searching' });
                }
            }

            if (parcelId) {
                const parcelRef = db.collection('parcels').doc(parcelId);
                t.update(parcelRef, { status: 'requested', paymentStatus: 'paid', paymentMethod: 'momo', publicToAgents: true });
                const parcelSnap = await parcelRef.get();
                if (parcelSnap.exists) {
                    await rtdb.ref(`pending_parcels/${parcelId}`).set({ ...parcelSnap.data(), status: 'requested' });
                }
            }

            if (orderId) {
                const orderRef = db.collection('food_orders').doc(orderId);
                t.set(orderRef, {
                    id: orderId,
                    userId,
                    vendorId: vendorId,
                    totalAmount: amount,
                    status: 'pending',
                    orderDate: FieldValue.serverTimestamp(),
                    items: cart || [],
                    paymentMethod: 'momo',
                    paymentStatus: 'paid'
                });
                // Broadcast to RTDB
                await rtdb.ref(`pending_orders/${vendorId}/${orderId}`).set({
                    id: orderId,
                    totalAmount: amount,
                    status: 'pending',
                    orderDate: Date.now()
                });
            }

            if (tripId && seats) {
                const tripRef = db.collection('trips').doc(tripId);
                t.update(tripRef, {
                    occupancy: FieldValue.increment(seats.length),
                    bookedSeats: FieldValue.arrayUnion(...seats)
                });
            }
        }
    });

    // Notify User
    if (status === 'SUCCESS') {
        const userDoc = await db.collection('users').doc(userId).get();
        const fcmToken = userDoc.data()?.fcmToken;
        if (fcmToken) {
            sendNotification({
                fcmToken,
                title: 'Mission Authorized! ✅',
                body: `Your payment of ₣${amount.toLocaleString()} is confirmed.`,
                data: { type: 'payment_success' }
            }).catch(console.error);
        }
    }

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error("Webhook Error:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
