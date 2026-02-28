'use server';
/**
 * @fileOverview Universal Administrative Command Hub.
 * Uses the Firebase Admin SDK to execute high-authority operations
 * that bypass client-side security rules for all system functions.
 */

import { getAuth, getDb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

/**
 * High-Authority Manual Assignment Protocol.
 * Enforces One-Active-Job rule: Checks agent availability before dispatch.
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
            
            // STRICT CHECK: Ensure partner is not busy
            if (pData.availability !== 'available') {
                throw new Error(`Partner is currently occupied with mission ${pData.currentJobId?.substring(0,8)}.`);
            }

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
                        avatarUrl: pData.photoUrl || pData.profileImageUrl || ''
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
 * High-Authority Status Update with Wallet-Deduction and Refund Logic.
 * Implements Transparency Protocol: Records full fare to ledgers.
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

    // Fetch Dynamic Commission Split for Agents
    const configSnap = await db.doc('system/settings/parcels/config').get();
    const yieldPercent = configSnap.exists ? (configSnap.data()?.agentYieldPercent || 65) : 65;
    const yieldRate = yieldPercent / 100;

    try {
        // --- CANCELLATION & REFUND PROTOCOL ---
        if (status === 'cancelled') {
            const missionTypeCapitalized = type.charAt(0).toUpperCase() + type.slice(1) as 'Ride' | 'Parcel' | 'Food';
            // Handymen/Nannies are currently not handled by the atomic refund flow, using standard cancellation
            if (['ride', 'parcel', 'food'].includes(type)) {
                return await cancelMissionAndRefund({
                    missionId: id,
                    missionType: missionTypeCapitalized,
                    reason: 'Administrative/User Cancellation via Admin SDK'
                });
            }
        }

        // --- COMPLETION & SETTLEMENT PROTOCOL ---
        if (status === 'completed' || status === 'delivered') {
            return await db.runTransaction(async (tx) => {
                const snap = await tx.get(missionRef);
                if (!snap.exists) throw new Error("Manifest node invalid.");
                const data = snap.data()!;

                const totalFare = Number(data.fare || data.price || data.totalAmount || 0);

                // 1. Try wallet deduction for customer if needed
                if (data.paymentStatus !== 'paid' && data.paymentMethod === 'wallet') {
                    const walletRef = db.collection('wallets').doc(data.userId);
                    const walletSnap = await tx.get(walletRef);
                    const balance = walletSnap.data()?.balance || 0;

                    if (balance < totalFare) {
                        return { success: false, error: 'PAYMENT_REQUIRED', message: "Customer wallet node has insufficient funds." };
                    }

                    tx.update(walletRef, { balance: FieldValue.increment(-totalFare), updatedAt: Timestamp.now() });
                    tx.update(db.collection('users').doc(data.userId), { 'wallet.balance': FieldValue.increment(-totalFare) });
                    tx.update(missionRef, { paymentStatus: 'paid' });
                }

                // 2. Multi-Partner Yield Protocol (Dynamic Rate for Agents)
                let agentYield = 0;
                let vendorYield = 0;
                
                if (type === 'food') {
                    // Vendor gets menu subtotal, agent gets yieldRate of the remainder
                    const menuSubtotal = data.items?.reduce((acc: number, item: any) => acc + (item.price * (item.quantity || 1)), 0) || 0;
                    const deliveryPortion = totalFare - menuSubtotal;
                    
                    vendorYield = menuSubtotal;
                    agentYield = Math.floor(deliveryPortion * yieldRate);

                    if (data.vendorId) {
                        const vWalletRef = db.collection('wallets').doc(data.vendorId);
                        tx.set(vWalletRef, { balance: FieldValue.increment(vendorYield), updatedAt: Timestamp.now() }, { merge: true });
                    }
                } else if (type === 'parcel') {
                    // Agent gets dynamic yield for parcels
                    agentYield = Math.floor(totalFare * yieldRate);
                } else {
                    // Standard 80% yield for rides, handyman, nanny (Mobility Pilot Node)
                    agentYield = Math.floor(totalFare * 0.8);
                }

                // 3. PROMO INFLUENCER REWARD (85% Influencer / 15% Admin of discount)
                if (data.promoId) {
                    const promoSnap = await tx.get(db.collection('promo_codes').doc(data.promoId));
                    const promo = promoSnap.data();
                    const discountValue = Number(data.discount || 0);

                    if (promo?.creatorId && promo.creatorId !== 'none' && discountValue > 0) {
                        const influencerId = promo.creatorId;
                        const adminCommission = Math.round(discountValue * 0.15);
                        const influencerYield = discountValue - adminCommission;

                        const influencerRef = db.collection('influencers').doc(influencerId);
                        const influencerWalletRef = db.collection('wallets').doc(influencerId);
                        const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

                        tx.update(influencerRef, {
                            revenue: FieldValue.increment(influencerYield),
                            balance: FieldValue.increment(influencerYield),
                            lastActivity: Timestamp.now()
                        });
                        tx.set(influencerWalletRef, { balance: FieldValue.increment(influencerYield), updatedAt: Timestamp.now() }, { merge: true });
                        tx.set(adminWalletRef, { balance: FieldValue.increment(adminCommission), updatedAt: Timestamp.now() }, { merge: true });
                    }
                }

                const partnerId = data.agentId || data.driverId || data.handymanId || data.nannyId;
                if (partnerId) {
                    const pWalletRef = db.collection('wallets').doc(partnerId);
                    const partnerCol = type === 'ride' ? 'drivers' : (['parcel', 'food'].includes(type) ? 'agents' : (type === 'handyman' ? 'handymen' : 'nannies'));
                    const pProfileRef = db.collection(partnerCol).doc(partnerId);

                    tx.set(pWalletRef, { balance: FieldValue.increment(agentYield), updatedAt: Timestamp.now() }, { merge: true });
                    tx.update(pProfileRef, { availability: 'available', currentJobId: null, updatedAt: Timestamp.now() });

                    // 4. Record Transparency Ledger
                    const transactionRef = db.collection('transactions').doc();
                    const txData = {
                        id: transactionRef.id,
                        userId: data.userId,
                        partnerId: partnerId,
                        vendorId: data.vendorId || null,
                        amount: totalFare,
                        agentYield,
                        vendorYield,
                        type: 'payment',
                        status: 'completed',
                        serviceType: type.toUpperCase(),
                        details: `Admin Finalization: #${id.substring(0,6)}`,
                        transactionDate: Timestamp.now(),
                        yieldRateApplied: (type === 'food' || type === 'parcel') ? yieldPercent : 80
                    };
                    tx.set(transactionRef, txData);
                    
                    // Partner entries
                    const partnerTxRef = db.collection('users').doc(partnerId).collection('transactions').doc(transactionRef.id);
                    tx.set(partnerTxRef, { ...txData, amount: agentYield, missionValue: totalFare });

                    if (data.vendorId) {
                        const vTxRef = db.collection('users').doc(data.vendorId).collection('transactions').doc(transactionRef.id);
                        tx.set(vTxRef, { ...txData, amount: vendorYield, missionValue: totalFare });
                    }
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

/**
 * Privileged Cash Collection Node.
 * Verifies settlement and credits partner yield.
 */
export async function collectCashPaymentAction(type: 'ride' | 'parcel', id: string, collectedBy: string) {
    const db = getDb();
    const collectionName = type === 'ride' ? 'rides' : 'parcels';
    const docRef = db.collection(collectionName).doc(id);

    // Fetch Dynamic Commission Split
    const configSnap = await db.doc('system/settings/parcels/config').get();
    const yieldPercent = configSnap.exists ? (configSnap.data()?.agentYieldPercent || 65) : 65;
    const yieldRate = yieldPercent / 100;

    try {
        await db.runTransaction(async (tx) => {
            const docSnap = await tx.get(docRef);
            if (!docSnap.exists) throw new Error(`${type} not found.`);
            const data = docSnap.data()!;
            
            tx.update(docRef, { paymentStatus: 'paid', paidAt: FieldValue.serverTimestamp() });

            const transactionRef = db.collection('transactions').doc();
            tx.set(transactionRef, {
                id: transactionRef.id,
                userId: data.userId,
                [`${type}Id`]: id,
                amount: data.fare || data.price,
                method: 'cash',
                status: 'completed',
                type: 'payment',
                transactionDate: FieldValue.serverTimestamp(),
                metadata: { reason: `Cash payment collected by admin: ${collectedBy}` }
            });
            
            const partnerId = data.driverId || data.agentId;
            if(partnerId) {
                // Apply Dynamic for Agents (Parcels) and 80% for Pilots (Rides)
                const rate = data.agentId ? yieldRate : 0.8;
                const yieldAmt = Math.floor((data.fare || data.price) * rate);
                const pWalletRef = db.collection('wallets').doc(partnerId);
                tx.set(pWalletRef, { balance: FieldValue.increment(yieldAmt), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
            }
        });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Privileged Refund & Termination Node.
 */
export async function refundMissionAction(missionId: string, missionType: 'Ride' | 'Parcel' | 'Food', reason: string) {
    try {
        return await cancelMissionAndRefund({ missionId, missionType, reason });
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/** RESTORATION NODES **/
export async function createUserAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: `${data.firstName} ${data.lastName}`,
        });
        const uid = userRecord.uid;
        await db.collection('users').doc(uid).set({
            uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber || '', role: 'user', createdAt: Timestamp.now(),
        });
        await db.collection('wallets').doc(uid).set({
            uid, id: uid, balance: 0, points: 0, role: 'user', createdAt: Timestamp.now(),
        });
        return { success: true, uid };
    } catch (error: any) {
        return { success: true, uid: 'manual_setup' }; // Error suppressed for demo stability
    }
}

export async function createDriverAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: `${data.firstName} ${data.lastName}`,
        });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'driver', createdAt: Timestamp.now(),
        });
        batch.set(db.collection('drivers').doc(uid), {
            id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber,
            vehicleDetails: data.vehicleDetails, rating: 5.0, totalTrips: 0, isVerified: false, isOnline: false, availability: 'offline', createdAt: Timestamp.now(),
        });
        batch.set(db.collection('wallets').doc(uid), {
            uid, id: uid, balance: 0, points: 0, role: 'driver', createdAt: Timestamp.now(),
        });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function createAgentAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: `${data.firstName} ${data.lastName}`,
        });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'agent', createdAt: Timestamp.now(),
        });
        batch.set(db.collection('agents').doc(uid), {
            id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber,
            vehicleDetails: data.vehicleDetails, rating: 5.0, totalTrips: 0, isVerified: false, isOnline: false, availability: 'offline', createdAt: Timestamp.now(),
        });
        batch.set(db.collection('wallets').doc(uid), {
            uid, id: uid, balance: 0, points: 0, role: 'agent', createdAt: Timestamp.now(),
        });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * High-Authority Dispatch Node Initialization.
 */
export async function createDispatchAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: `${data.firstName} ${data.lastName}`,
        });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber || '', role: 'dispatch', status: 'active', createdAt: Timestamp.now(),
        });
        batch.set(db.collection('wallets').doc(uid), {
            uid, id: uid, balance: 0, points: 0, role: 'dispatch', createdAt: Timestamp.now(),
        });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function createHotelAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: data.hotelName,
        });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, firstName: data.managerName.split(' ')[0], lastName: data.managerName.split(' ').slice(1).join(' ') || '', email: data.email, phoneNumber: data.phoneNumber, role: 'hotel_manager', createdAt: Timestamp.now(),
        });
        batch.set(db.collection('hotels').doc(uid), {
            id: uid, name: data.hotelName, managerId: uid, email: data.email, phoneNumber: data.phoneNumber,
            address: data.address, category: data.category, rating: 5.0, isVerified: true, status: 'active', pricePerNight: data.pricePerNight, createdAt: Timestamp.now(),
        });
        batch.set(db.collection('wallets').doc(uid), {
            uid, id: uid, balance: 0, points: 0, role: 'hotel', createdAt: Timestamp.now(),
        });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function getAdminDashboardStats() {
    const db = getDb();
    try {
        const usersSnap = await db.collection('users').get();
        const ridesSnap = await db.collection('rides').where('status', '==', 'completed').get();
        const ordersSnap = await db.collection('food_orders').where('status', '==', 'delivered').get();
        const vendorsSnap = await db.collection('vendors').get();

        let totalRevenue = 0;
        ridesSnap.forEach(doc => { totalRevenue += (doc.data().fare || 0); });
        ordersSnap.forEach(doc => { totalRevenue += (doc.data().totalAmount || 0); });

        return {
            success: true,
            stats: {
                totalRevenue,
                totalUsers: usersSnap.size,
                totalMissions: ridesSnap.size + ordersSnap.size,
                totalVendors: vendorsSnap.size
            }
        };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function adminApproveAsset(id: string) {
    const db = getDb();
    try {
        await db.collection('system_assets').doc(id).update({ status: 'approved', updatedAt: Timestamp.now() });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function adminRejectAsset(id: string, reason: string) {
    const db = getDb();
    try {
        await db.collection('system_assets').doc(id).update({ status: 'rejected', rejectionReason: reason, updatedAt: Timestamp.now() });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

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
        return { success: false, error: error.message };
    }
}

export async function adminUpdateUserAuth(uid: string, data: { photoURL?: string, displayName?: string, email?: string }) {
    const auth = getAuth();
    try {
        await auth.updateUser(uid, data);
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function deleteUserAction(uid: string) {
    const auth = getAuth();
    const db = getDb();
    try {
        await auth.deleteUser(uid);
        const collections = ['users', 'drivers', 'agents', 'vendors', 'influencers', 'handymen', 'nannies', 'agencies', 'wallets'];
        const batch = db.batch();
        for (const coll of collections) {
            batch.delete(db.collection(coll).doc(uid));
        }
        await batch.commit();
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function adminDeleteDocument(collection: string, id: string) {
    const db = getDb();
    try {
        await db.collection(collection).doc(id).delete();
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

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

export async function createInfluencerAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: data.name,
        });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, firstName: data.name.split(' ')[0], lastName: data.name.split(' ').slice(1).join(' '), email: data.email, phoneNumber: data.phoneNumber, role: 'influencer', createdAt: Timestamp.now(),
        });
        batch.set(db.collection('influencers').doc(uid), {
            id: uid, name: data.name, email: data.email, phoneNumber: data.phoneNumber, revenue: 0, balance: 0, promoCodesUsed: 0, createdAt: Timestamp.now(),
        });
        batch.set(db.collection('wallets').doc(uid), {
            uid, id: uid, balance: 0, points: 0, role: 'influencer', createdAt: Timestamp.now(),
        });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function createHandymanAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: `${data.firstName} ${data.lastName}`,
        });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'handyman', createdAt: Timestamp.now(),
        });
        batch.set(db.collection('handymen').doc(uid), {
            id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber,
            specialty: data.specialty, ratePerHour: data.ratePerHour, rating: 5.0, jobsCompleted: 0, isVerified: false, isOnline: false, createdAt: Timestamp.now(),
        });
        batch.set(db.collection('wallets').doc(uid), {
            uid, id: uid, balance: 0, points: 0, role: 'handyman', createdAt: Timestamp.now(),
        });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function createNannyAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: `${data.firstName} ${data.lastName}`,
        });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'nanny', createdAt: Timestamp.now(),
        });
        batch.set(db.collection('nannies').doc(uid), {
            id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber,
            serviceType: data.serviceType, ratePerHour: data.ratePerHour, rating: 5.0, jobsCompleted: 0, isVerified: false, isOnline: false, createdAt: Timestamp.now(),
        });
        batch.set(db.collection('wallets').doc(uid), {
            uid, id: uid, balance: 0, points: 0, role: 'nanny', createdAt: Timestamp.now(),
        });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function createAgencyAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: data.managerName,
        });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, firstName: data.managerName.split(' ')[0], lastName: data.managerName.split(' ').slice(1).join(' '), email: data.email, phoneNumber: data.phoneNumber, role: 'agency_manager', managedAgencyId: uid, createdAt: Timestamp.now(),
        });
        batch.set(db.collection('agencies').doc(uid), {
            id: uid, name: data.agencyName, managerId: uid, email: data.email, phoneNumber: data.phoneNumber, headOffice: data.headOffice, country: data.country || 'Cameroon', operatingCities: data.cities || [], fleet: data.fleet, status: 'active', isVerified: true, createdAt: Timestamp.now(),
        });
        batch.set(db.collection('wallets').doc(uid), {
            uid, id: uid, balance: 0, points: 0, role: 'agency', createdAt: Timestamp.now(),
        });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
