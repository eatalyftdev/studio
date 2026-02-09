
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb, getRtdb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

/**
 * @fileOverview Hardened MeSomb Webhook Handler (Enterprise Protocol).
 * This handler uses the Admin SDK to bypass security rules and perform
 * atomic mission provisioning upon payment confirmation.
 */

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    
    // MeSomb Payload normalization
    const status = data.status || (data.success ? 'SUCCESS' : 'FAILED');
    const amount = Number(data.amount);
    const trxID = data.trxID || data.id;

    if (!trxID) {
        console.warn("MeSomb Webhook: Received payload without transaction ID.");
        return NextResponse.json({ success: false, message: "Invalid payload" });
    }

    const db = getDb();
    const rtdb = getRtdb();
    
    // 1. Locate the platform transaction (Global Ledger)
    const transactionRef = db.collection('transactions').doc(trxID);
    const transactionDoc = await transactionRef.get();

    if (!transactionDoc.exists) {
        console.error(`MeSomb Webhook: No matching platform record found for ID ${trxID}`);
        await db.collection('orphan_payments').doc(trxID).set({
            payload: data,
            receivedAt: FieldValue.serverTimestamp()
        });
        return NextResponse.json({ success: true, message: "Orphan logged" });
    }

    const txData = transactionDoc.data()!;
    const { userId, rideId, parcelId, orderId, serviceType } = txData;

    // 2. Atomic Mission Provisioning & Wallet Sync
    await db.runTransaction(async (t) => {
        // Update Transaction Status
        t.update(transactionRef, { 
            status: status === 'SUCCESS' ? 'completed' : 'failed', 
            updatedAt: FieldValue.serverTimestamp(),
            rawGatewayResponse: data
        });

        if (status === 'SUCCESS') {
            const walletRef = db.collection('wallets').doc(userId);
            const userRef = db.collection('users').doc(userId);

            // Update Wallet Balance
            t.set(walletRef, { 
                balance: FieldValue.increment(amount),
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });

            t.set(userRef, {
                'wallet.balance': FieldValue.increment(amount)
            }, { merge: true });

            // ACTIVATE MISSION NODES
            if (rideId) {
                const rideRef = db.collection('rides').doc(rideId);
                t.update(rideRef, { 
                    status: 'searching', 
                    paymentStatus: 'paid',
                    paymentMethod: 'momo',
                    publicToDrivers: true,
                    updatedAt: FieldValue.serverTimestamp()
                });
                // Sync to RTDB for real-time driver broadcasting
                const rideSnap = await rideRef.get();
                if (rideSnap.exists) {
                    await rtdb.ref(`pending_rides/${rideId}`).set({ ...rideSnap.data(), status: 'searching' });
                }
            }

            if (parcelId) {
                const parcelRef = db.collection('parcels').doc(parcelId);
                t.update(parcelRef, { 
                    status: 'requested', 
                    paymentStatus: 'paid',
                    paymentMethod: 'momo',
                    publicToAgents: true,
                    updatedAt: FieldValue.serverTimestamp()
                });
                // Sync to RTDB for real-time agent broadcasting
                const parcelSnap = await parcelRef.get();
                if (parcelSnap.exists) {
                    await rtdb.ref(`pending_parcels/${parcelId}`).set({ ...parcelSnap.data(), status: 'requested' });
                }
            }

            if (orderId) {
                const orderRef = db.collection('food_orders').doc(orderId);
                t.update(orderRef, { 
                    status: 'pending',
                    updatedAt: FieldValue.serverTimestamp()
                });
            }
        }
    });

    // 3. Dispatch Success Alerts
    if (status === 'SUCCESS') {
        const userDoc = await db.collection('users').doc(userId).get();
        const userData = userDoc.data();
        if (userData?.fcmToken) {
            sendNotification({
                fcmToken: userData.fcmToken,
                title: 'Mission Authorized! ✅',
                body: `Your ${serviceType || 'Payment'} of ₣${amount.toLocaleString()} is confirmed.`,
                data: { type: 'payment_success' }
            }).catch(err => console.error("FCM: Webhook alert failed", err));
        }
    }

    return NextResponse.json({ success: true, status: 'PROCESSED' });

  } catch (error: any) {
    console.error("MeSomb Webhook Protocol Exception:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
