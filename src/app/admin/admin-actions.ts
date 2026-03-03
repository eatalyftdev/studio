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
 * High-Authority Transaction Ledger Export.
 * Generates a high-fidelity CSV manifest for financial auditing.
 */
export async function exportTransactionsCSVAction() {
    const db = getDb();
    if (!db) return { success: false, error: "Database node offline." };

    try {
        // Dynamic import to prevent build-time module resolution conflicts
        const { Parser } = require('json2csv');
        const snap = await db.collection('transactions').orderBy('transactionDate', 'desc').limit(1000).get();
        const rows = snap.docs.map(doc => {
            const data = doc.data();
            const date = data.transactionDate?.toDate ? data.transactionDate.toDate().toISOString() : '';
            return {
                Reference: doc.id,
                Date: date,
                UserId: data.userId || 'N/A',
                Amount: data.amount || 0,
                Fee: data.fee || 0,
                Total: data.totalAmount || data.amount || 0,
                Status: data.status || 'PENDING',
                Vertical: data.serviceType || 'Audit',
                Method: data.method || 'MOMO'
            };
        });

        if (rows.length === 0) return { success: false, error: "No transaction nodes found in registry." };

        const fields = ['Reference', 'Date', 'UserId', 'Amount', 'Fee', 'Total', 'Status', 'Vertical', 'Method'];
        const json2csvParser = new Parser({ fields });
        const csvContent = json2csvParser.parse(rows);
        
        return { success: true, csv: csvContent };
    } catch (error: any) {
        console.error("[Admin Export] Failure:", error.message);
        return { success: false, error: error.message };
    }
}

/**
 * High-Authority Manual Assignment Protocol.
 */
export async function adminAssignMissionAction(payload: {
    missionId: string;
    missionType: 'ride' | 'parcel' | 'food';
    partnerId: string;
}) {
    const db = getDb();
    if (!db) return { success: false, error: "Database node offline." };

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
            
            if (pData.availability !== 'available') {
                throw new Error(`Partner is currently occupied.`);
            }

            const userSnap = await tx.get(db.collection('users').doc(mData.userId));
            const userData = userSnap.data() || {};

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
 */
export async function updateMissionStatusAction(type: 'ride' | 'parcel' | 'food' | 'handyman' | 'nanny', id: string, status: string) {
    const db = getDb();
    if (!db) return { success: false, error: "Database node offline." };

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
        if (status === 'cancelled') {
            const missionTypeCapitalized = type.charAt(0).toUpperCase() + type.slice(1) as 'Ride' | 'Parcel' | 'Food';
            if (['ride', 'parcel', 'food'].includes(type)) {
                return await cancelMissionAndRefund({
                    missionId: id,
                    missionType: missionTypeCapitalized,
                    reason: 'Administrative Cancellation via Admin SDK'
                });
            }
        }

        if (status === 'completed' || status === 'delivered') {
            return await db.runTransaction(async (tx) => {
                const snap = await tx.get(missionRef);
                if (!snap.exists) throw new Error("Manifest node invalid.");
                const data = snap.data()!;

                const totalFare = Number(data.fare || data.price || data.totalAmount || 0);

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

                // INFLUENCER REWARD PROTOCOL (65% Influencer / 35% Admin Split of applied discount)
                if (data.promoId) {
                    const promoSnap = await tx.get(db.collection('promo_codes').doc(data.promoId));
                    const promo = promoSnap.data();
                    const discountValue = Number(data.discount || 0);
                    if (promo?.creatorId && promo.creatorId !== 'none' && discountValue > 0) {
                        const influencerId = promo.creatorId;
                        const adminCommission = Math.round(discountValue * 0.35);
                        const influencerYield = discountValue - adminCommission;
                        
                        const influencerRef = db.collection('influencers').doc(influencerId);
                        tx.set(influencerRef, {
                            revenue: FieldValue.increment(influencerYield),
                            balance: FieldValue.increment(influencerYield),
                            lastActivity: Timestamp.now()
                        }, { merge: true });
                        tx.set(db.collection('wallets').doc(influencerId), { balance: FieldValue.increment(influencerYield), updatedAt: Timestamp.now() }, { merge: true });
                        tx.set(db.collection('wallets').doc(ADMIN_UID), { balance: FieldValue.increment(adminCommission), updatedAt: Timestamp.now() }, { merge: true });
                    }
                }

                const partnerId = data.agentId || data.driverId || data.handymanId || data.nannyId;
                if (partnerId) {
                    const agentYield = Math.floor(totalFare * 0.8);
                    const pWalletRef = db.collection('wallets').doc(partnerId);
                    const partnerCol = type === 'ride' ? 'drivers' : (['parcel', 'food'].includes(type) ? 'agents' : (type === 'handyman' ? 'handymen' : 'nannies'));
                    tx.set(pWalletRef, { balance: FieldValue.increment(agentYield), updatedAt: Timestamp.now() }, { merge: true });
                    tx.update(db.collection(partnerCol).doc(partnerId), { availability: 'available', currentJobId: null, updatedAt: Timestamp.now() });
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

export async function createUserAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({
            email: data.email, password: data.password, displayName: `${data.firstName} ${data.lastName}`,
        });
        const uid = userRecord.uid;
        await db.collection('users').doc(uid).set({
            uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber || '', role: 'user', createdAt: Timestamp.now(),
        });
        await db.collection('wallets').doc(uid).set({
            uid, id: uid, balance: 0, points: 0, role: 'user', createdAt: Timestamp.now(),
        });
        return { success: true, uid };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function createDriverAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: `${data.firstName} ${data.lastName}`, });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), { uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'driver', createdAt: Timestamp.now(), });
        batch.set(db.collection('drivers').doc(uid), { id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, vehicleDetails: data.vehicleDetails, rating: 5.0, totalTrips: 0, isVerified: false, isOnline: false, availability: 'offline', createdAt: Timestamp.now(), });
        batch.set(db.collection('wallets').doc(uid), { uid, id: uid, balance: 0, points: 0, role: 'driver', createdAt: Timestamp.now(), });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function createAgentAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: `${data.firstName} ${data.lastName}`, });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), { uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'agent', createdAt: Timestamp.now(), });
        batch.set(db.collection('agents').doc(uid), { id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, vehicleDetails: data.vehicleDetails, rating: 5.0, totalTrips: 0, isVerified: false, isOnline: false, availability: 'offline', createdAt: Timestamp.now(), });
        batch.set(db.collection('wallets').doc(uid), { uid, id: uid, balance: 0, points: 0, role: 'agent', createdAt: Timestamp.now(), });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function createInfluencerAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: data.name, });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), { uid, id: uid, firstName: data.name.split(' ')[0], lastName: data.name.split(' ').slice(1).join(' '), email: data.email, phoneNumber: data.phoneNumber, role: 'influencer', createdAt: Timestamp.now(), });
        batch.set(db.collection('influencers').doc(uid), { id: uid, name: data.name, email: data.email, phoneNumber: data.phoneNumber, revenue: 0, balance: 0, promoCodesUsed: 0, createdAt: Timestamp.now(), });
        batch.set(db.collection('wallets').doc(uid), { uid, id: uid, balance: 0, points: 0, role: 'influencer', createdAt: Timestamp.now(), });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function createHandymanAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: `${data.firstName} ${data.lastName}`, });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), { uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'handyman', createdAt: Timestamp.now(), });
        batch.set(db.collection('handymen').doc(uid), { id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, specialty: data.specialty, ratePerHour: data.ratePerHour, rating: 5.0, jobsCompleted: 0, isVerified: false, isOnline: false, createdAt: Timestamp.now(), });
        batch.set(db.collection('wallets').doc(uid), { uid, id: uid, balance: 0, points: 0, role: 'handyman', createdAt: Timestamp.now(), });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function createNannyAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: `${data.firstName} ${data.lastName}`, });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), { uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'nanny', createdAt: Timestamp.now(), });
        batch.set(db.collection('nannies').doc(uid), { id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, serviceType: data.serviceType, ratePerHour: data.ratePerHour, rating: 5.0, jobsCompleted: 0, isVerified: false, isOnline: false, createdAt: Timestamp.now(), });
        batch.set(db.collection('wallets').doc(uid), { uid, id: uid, balance: 0, points: 0, role: 'nanny', createdAt: Timestamp.now(), });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function deleteUserAction(uid: string) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        await auth.deleteUser(uid);
        const collections = ['users', 'drivers', 'agents', 'vendors', 'influencers', 'handymen', 'nannies', 'agencies', 'wallets'];
        const batch = db.batch();
        for (const coll of collections) { batch.delete(db.collection(coll).doc(uid)); }
        await batch.commit();
        return { success: true };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function adminUpdateDocument(collection: string, id: string, data: any) {
    const db = getDb();
    if (!db) return { success: false, error: "Database node offline." };

    try { await db.collection(collection).doc(id).update({ ...data, updatedAt: Timestamp.now(), lastModifiedBy: 'admin_node' }); return { success: true }; }
    catch (error: any) { return { success: false, error: error.message }; }
}

export async function adminAdjustWalletAction(userId: string, data: { balance: number, points: number, reason: string }) {
    const db = getDb();
    if (!db) return { success: false, error: "Database node offline." };

    try {
        await db.runTransaction(async (tx) => {
            const walletRef = db.collection('wallets').doc(userId);
            const userRef = db.collection('users').doc(userId);
            const transactionRef = db.collection('transactions').doc();
            const walletSnap = await tx.get(walletRef);
            const currentBalance = walletSnap.exists ? (walletSnap.data()?.balance || 0) : 0;
            const delta = data.balance - currentBalance;
            tx.set(walletRef, { balance: data.balance, points: data.points, updatedAt: Timestamp.now() }, { merge: true });
            tx.update(userRef, { 'wallet.balance': data.balance, 'wallet.points': data.points });
            if (delta !== 0) {
                const txData = { id: transactionRef.id, userId, amount: Math.abs(delta), type: delta > 0 ? 'credit' : 'debit', status: 'completed', details: `Admin Adjustment: ${data.reason}`, serviceType: 'System Adjustment', method: 'admin', transactionDate: Timestamp.now() };
                tx.set(transactionRef, txData);
            }
        });
        return { success: true };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function getAdminDashboardStats() {
    const db = getDb();
    if (!db) return { success: false, error: "Database node offline." };

    try {
        const usersSnap = await db.collection('users').get();
        const ridesSnap = await db.collection('rides').where('status', '==', 'completed').get();
        const ordersSnap = await db.collection('food_orders').where('status', '==', 'delivered').get();
        const vendorsSnap = await db.collection('vendors').get();
        let totalRevenue = 0;
        ridesSnap.forEach(doc => { totalRevenue += (doc.data().fare || 0); });
        ordersSnap.forEach(doc => { totalRevenue += (doc.data().totalAmount || 0); });
        return { success: true, stats: { totalRevenue, totalUsers: usersSnap.size, totalMissions: ridesSnap.size + ordersSnap.size, totalVendors: vendorsSnap.size } };
    } catch (error: any) { return { success: false, error: error.message }; }
}
