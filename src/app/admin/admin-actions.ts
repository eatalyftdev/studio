'use server';
/**
 * @fileOverview Universal Administrative Command Hub.
 * Uses the Firebase Admin SDK to execute high-authority operations
 * that bypass client-side security rules for all system functions.
 */

import { getAuth, getDb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';

/**
 * High-Authority Manual Assignment Protocol.
 * Pairs a mission manifest with a partner node and initializes the chat node.
 */
export async function adminAssignMissionAction(payload: {
    missionId: string;
    missionType: 'ride' | 'parcel' | 'food';
    partnerId: string;
}) {
    const db = getDb();
    const { missionId, missionType, partnerId } = payload;

    const collectionMap = { ride: 'rides', parcel: 'parcels', food: 'food_orders' };
    const partnerCollection = missionType === 'ride' ? 'drivers' : 'agents';
    const idField = missionType === 'ride' ? 'driverId' : 'agentId';
    const statusMap = { ride: 'matched', parcel: 'assigned', food: 'out_for_delivery' };

    try {
        return await db.runTransaction(async (tx) => {
            const missionRef = db.collection(collectionMap[missionType]).doc(missionId);
            const partnerRef = db.collection(partnerCollection).doc(partnerId);

            const mSnap = await tx.get(missionRef);
            const pSnap = await tx.get(partnerRef);

            if (!mSnap.exists) throw new Error("Manifest node missing.");
            if (!pSnap.exists) throw new Error("Partner node missing.");

            const mData = mSnap.data()!;
            const pData = pSnap.data()!;

            if (mData[idField]) throw new Error("Mission already assigned.");

            // 1. Resolve Identities for Chat Sync
            const userSnap = await tx.get(db.collection('users').doc(mData.userId));
            const userData = userSnap.data() || {};

            // 2. Initialize Secure Chat Node
            const chatRef = db.collection('chats').doc();
            tx.set(chatRef, {
                id: chatRef.id,
                participants: [mData.userId, partnerId],
                participantsData: {
                    [mData.userId]: { 
                        name: `${userData.firstName || 'User'} ${userData.lastName || ''}`.trim(), 
                        role: 'user',
                        avatarUrl: userData.photoURL || ''
                    },
                    [partnerId]: { 
                        name: `${pData.firstName} ${pData.lastName}`, 
                        role: missionType === 'ride' ? 'driver' : 'agent',
                        avatarUrl: pData.photoUrl || ''
                    }
                },
                [`${missionType}Id`]: missionId,
                category: missionType,
                createdAt: Timestamp.now(),
                updatedAt: Timestamp.now(),
                lastMessage: null
            });

            // 3. Atomic State Shift
            tx.update(missionRef, {
                [idField]: partnerId,
                chatId: chatRef.id,
                status: statusMap[missionType],
                assignedAt: Timestamp.now(),
                updatedAt: Timestamp.now(),
                adminDispatch: true
            });

            tx.update(partnerRef, {
                availability: 'busy',
                currentJobId: missionId,
                updatedAt: Timestamp.now()
            });

            return { success: true, chatId: chatRef.id };
        });
    } catch (error: any) {
        console.error("Admin Dispatch Failure:", error.message);
        return { success: false, error: error.message };
    }
}

/**
 * Updates a user's Firebase Authentication profile.
 */
export async function adminUpdateUserAuth(uid: string, data: { photoURL?: string, displayName?: string, email?: string }) {
    const auth = getAuth();
    try {
        await auth.updateUser(uid, data);
        return { success: true };
    } catch (error: any) {
        console.error(`Admin: Auth sync failure for ${uid}:`, error.message);
        return { success: false, error: error.message };
    }
}

/**
 * Generic high-authority document update.
 */
export async function adminUpdateDocument(collection: string, id: string, data: any) {
    const db = getDb();
    try {
        await db.collection(collection).doc(id).update({
            ...data,
            updatedAt: Timestamp.now(),
            lastModifiedBy: 'admin_terminal'
        });
        return { success: true };
    } catch (error: any) {
        console.error(`Admin: Update failure on ${collection}/${id}:`, error.message);
        return { success: false, error: error.message };
    }
}

/**
 * Adjusts a user's wallet balance and logs the transaction.
 */
export async function adminAdjustWalletAction(userId: string, data: { balance: number, points: number, reason: string }) {
    const db = getDb();
    try {
        await db.runTransaction(async (tx) => {
            const walletRef = db.collection('wallets').doc(userId);
            const userRef = db.collection('users').doc(userId);
            const transactionRef = db.collection('transactions').doc();

            const walletSnap = await tx.get(walletRef);
            const currentBalance = walletSnap.exists ? (walletSnap.data()?.balance || 0) : 0;
            const delta = data.balance - currentBalance;

            tx.set(walletRef, {
                balance: data.balance,
                points: data.points,
                updatedAt: Timestamp.now()
            }, { merge: true });

            tx.update(userRef, {
                'wallet.balance': data.balance,
                'wallet.points': data.points
            });

            if (delta !== 0) {
                const txData = {
                    id: transactionRef.id,
                    userId,
                    amount: Math.abs(delta),
                    type: delta > 0 ? 'credit' : 'debit',
                    status: 'completed',
                    details: `Admin Adjustment: ${data.reason}`,
                    serviceType: 'System Adjustment',
                    method: 'admin',
                    transactionDate: Timestamp.now()
                };
                tx.set(transactionRef, txData);
                tx.set(db.collection('users').doc(userId).collection('transactions').doc(transactionRef.id), txData);
            }
        });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Terminal reversal protocol.
 */
export async function refundMissionAction(missionId: string, type: 'Ride' | 'Parcel' | 'Food' | 'Handyman' | 'Nanny', reason: string) {
    return cancelMissionAndRefund({ missionId, missionType: type as any, reason });
}

/**
 * High-Authority Status Update with Wallet-Deduction Logic.
 * If set to 'delivered' or 'completed', attempts wallet deduction if not paid.
 */
export async function updateMissionStatusAction(type: 'ride' | 'parcel' | 'food' | 'handyman' | 'nanny', id: string, status: string) {
    const db = getDb();
    const collMap = {
        ride: 'rides',
        parcel: 'parcels',
        food: 'food_orders',
        handyman: 'handyman_jobs',
        nanny: 'nanny_jobs'
    };
    
    const collectionName = collMap[type];
    const missionRef = db.collection(collectionName).doc(id);

    try {
        if (status === 'completed' || status === 'delivered') {
            return await db.runTransaction(async (tx) => {
                const snap = await tx.get(missionRef);
                if (!snap.exists) throw new Error("Manifest node invalid.");
                const data = snap.data()!;

                const amount = Number(data.fare || data.price || data.totalAmount || 0);

                // Try wallet deduction for customer if needed
                if (data.paymentStatus !== 'paid' && data.paymentMethod === 'wallet') {
                    const walletRef = db.collection('wallets').doc(data.userId);
                    const walletSnap = await tx.get(walletRef);
                    const balance = walletSnap.data()?.balance || 0;

                    if (balance < amount) {
                        return { success: false, error: 'PAYMENT_REQUIRED', message: "Customer wallet node has insufficient funds." };
                    }

                    tx.update(walletRef, { balance: FieldValue.increment(-amount), updatedAt: Timestamp.now() });
                    tx.update(db.collection('users').doc(data.userId), { 'wallet.balance': FieldValue.increment(-amount) });
                    tx.update(missionRef, { paymentStatus: 'paid' });
                }

                // Partner Yield (80%)
                const partnerId = data.agentId || data.driverId || data.handymanId || data.nannyId;
                if (partnerId) {
                    const yieldAmt = Math.floor(amount * 0.8);
                    const pWalletRef = db.collection('wallets').doc(partnerId);
                    const pProfileRef = db.collection(type === 'ride' ? 'drivers' : (type === 'parcel' || type === 'food' ? 'agents' : (type === 'handyman' ? 'handymen' : 'nannies'))).doc(partnerId);

                    tx.set(pWalletRef, { balance: FieldValue.increment(yieldAmt), updatedAt: Timestamp.now() }, { merge: true });
                    tx.update(pProfileRef, { availability: 'available', currentJobId: null, updatedAt: Timestamp.now() });
                }

                tx.update(missionRef, { status, updatedAt: Timestamp.now(), lastModifiedBy: 'admin_node' });
                return { success: true };
            });
        }

        await missionRef.update({ status, updatedAt: Timestamp.now(), lastModifiedBy: 'admin_node' });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function collectCashPaymentAction(type: 'ride' | 'parcel', id: string, collectedBy: string) {
    const db = getDb();
    const collectionName = type === 'ride' ? 'rides' : 'parcels';
    const docRef = db.collection(collectionName).doc(id);

    try {
        await db.runTransaction(async (t) => {
            const docSnap = await t.get(docRef);
            if (!docSnap.exists) throw new Error(`${type} node not found.`);
            const data = docSnap.data()!;
            
            t.update(docRef, { paymentStatus: 'paid', paidAt: Timestamp.now() });

            const transactionRef = db.collection('transactions').doc();
            t.set(transactionRef, {
                id: transactionRef.id,
                userId: data.userId,
                [`${type}Id`]: id,
                amount: data.fare || data.price,
                method: 'cash',
                status: 'completed',
                type: 'payment',
                transactionDate: Timestamp.now(),
                metadata: { reason: `Cash payment collected by admin: ${collectedBy}` }
            });
            
            const partnerId = data.driverId || data.agentId;
            if(partnerId) {
                const payoutRef = db.collection('payouts').doc();
                const gross = data.fare || data.price;
                const commission = gross * 0.2;
                t.set(payoutRef, {
                    id: payoutRef.id,
                    partnerId: partnerId,
                    [`${type}Id`]: id,
                    grossAmount: gross,
                    commission: commission,
                    netAmount: gross - commission,
                    status: 'pending',
                    createdAt: Timestamp.now()
                });
            }
        });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
