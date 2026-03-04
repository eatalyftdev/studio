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
 * High-Authority Mission Refund Protocol.
 * Facilitates terminal mission cancellation and atomic wallet reversals.
 */
export async function refundMissionAction(missionId: string, missionType: 'Ride' | 'Parcel' | 'Food', reason?: string) {
    return cancelMissionAndRefund({ 
        missionId, 
        missionType, 
        reason: reason || 'Administrative termination' 
    });
}

/**
 * High-Authority Cash Collection Protocol.
 * Synchronizes manual payments with partner yields and influencer rewards.
 */
export async function collectCashPaymentAction(type: string, id: string, collectedBy: string) {
    const db = getDb();
    if (!db) return { success: false, error: "Database node offline." };

    try {
        const collectionMap: Record<string, string> = {
            ride: 'rides',
            food: 'food_orders',
            parcel: 'parcels',
            handyman: 'handyman_jobs',
            nanny: 'nanny_jobs',
            bus: 'bus',
            hotel: 'hotel_bookings'
        };

        const collectionName = collectionMap[type.toLowerCase()] || type;
        const docRef = db.collection(collectionName).doc(id);

        await db.runTransaction(async (t) => {
            const docSnap = await t.get(docRef);
            if (!docSnap.exists) throw new Error(`${type} manifest node not found.`);
            const data = docSnap.data()!;
            
            const totalAmount = Number(data.fare || data.price || data.totalAmount || data.totalCost || data.estimatedCost || 0);
            const discountAmount = Number(data.discount || data.discountAmount || 0);

            // 1. Update Manifest Node
            t.update(docRef, { paymentStatus: 'paid', paidAt: FieldValue.serverTimestamp() });

            // 2. INFLUENCER REWARD PROTOCOL (65% Influencer / 35% Admin of discount)
            if (data.promoId && discountAmount > 0) {
                const promoSnap = await t.get(db.collection('promo_codes').doc(data.promoId));
                const promoData = promoSnap.data();

                if (promoData?.creatorId && promoData.creatorId !== 'none') {
                    const influencerId = promoData.creatorId;
                    const adminCommission = Math.round(discountAmount * 0.35);
                    const influencerYield = discountAmount - adminCommission;

                    const influencerRef = db.collection('influencers').doc(influencerId);
                    const influencerWalletRef = db.collection('wallets').doc(influencerId);
                    const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

                    t.set(influencerRef, {
                        revenue: FieldValue.increment(influencerYield),
                        balance: FieldValue.increment(influencerYield),
                        lastActivity: FieldValue.serverTimestamp()
                    }, { merge: true });
                    t.set(influencerWalletRef, { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                    t.set(adminWalletRef, { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                    
                    // Record Split in Ledger
                    const rewardTxRef = db.collection('transactions').doc();
                    t.set(rewardTxRef, {
                        id: rewardTxRef.id,
                        type: 'promo_reward_split',
                        influencerId,
                        discountAmount,
                        influencerYield,
                        adminCommission,
                        promoId: data.promoId,
                        transactionDate: FieldValue.serverTimestamp(),
                        status: 'completed'
                    });
                }
            }

            // 3. RECORD AUDIT LEDGER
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
            
            // 4. SYNC PARTNER YIELD
            const partnerId = data.driverId || data.agentId || data.handymanId || data.nannyId || data.vendorId || data.hotelId || data.agencyId;
            if(partnerId) {
                const partnerWalletRef = db.collection('wallets').doc(partnerId);
                
                // Define Yield Rates
                let yieldRate = 0.65; // Default for Logistics & Services
                if (type === 'ride') yieldRate = 0.8;
                if (type === 'bus') yieldRate = 0.92;
                if (type === 'hotel') yieldRate = 0.9;
                if (type === 'food') {
                    // Specific logic for food: Vendor gets menu total, Agent gets delivery split
                    const menuSubtotal = data.items?.reduce((acc: number, item: any) => acc + (item.price * item.quantity), 0) || 0;
                    const deliveryPortion = totalAmount - menuSubtotal;
                    
                    // Credit Vendor
                    if (data.vendorId) {
                        const vWallet = db.collection('wallets').doc(data.vendorId);
                        t.set(vWallet, { balance: FieldValue.increment(menuSubtotal), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                    }
                    
                    // Update main partner yield to be just the delivery portion split
                    const netYield = Math.floor(deliveryPortion * 0.65);
                    t.set(partnerWalletRef, { balance: FieldValue.increment(netYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                } else {
                    const netYield = Math.floor(totalAmount * yieldRate);
                    t.set(partnerWalletRef, { 
                        balance: FieldValue.increment(netYield), 
                        updatedAt: FieldValue.serverTimestamp() 
                    }, { merge: true });
                }
            }
        });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * High-Authority Transaction Ledger Export.
 */
export async function exportTransactionsCSVAction() {
    const db = getDb();
    if (!db) return { success: false, error: "Database node offline." };

    try {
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

        if (rows.length === 0) return { success: false, error: "No transaction nodes found." };

        const fields = ['Reference', 'Date', 'UserId', 'Amount', 'Fee', 'Total', 'Status', 'Vertical', 'Method'];
        const json2csvParser = new Parser({ fields });
        const csvContent = json2csvParser.parse(rows);
        
        return { success: true, csv: csvContent };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * High-Authority Dispatch Initialization.
 */
export async function createDispatchAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: `${data.firstName} ${data.lastName}`,
        });
        const uid = userRecord.uid;
        const batch = db.batch();
        
        batch.set(db.collection('users').doc(uid), {
            uid,
            id: uid,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber || '',
            role: 'dispatch',
            status: 'active',
            createdAt: Timestamp.now(),
        });
        
        batch.set(db.collection('wallets').doc(uid), {
            uid,
            id: uid,
            balance: 0,
            points: 0,
            role: 'dispatch',
            createdAt: Timestamp.now(),
        });

        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * High-Authority Agency Hub Deployment.
 */
export async function createAgencyAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: data.managerName,
        });
        const uid = userRecord.uid;
        const batch = db.batch();

        batch.set(doc(firestore, 'users', uid), {
            uid, id: uid, role: "agency_manager", active: true,
            firstName: data.managerName.split(' ')[0],
            lastName: data.managerName.split(' ').slice(1).join(' '),
            email: data.email, phoneNumber: data.phoneNumber,
            managedAgencyId: uid, createdAt: Timestamp.now()
        });

        batch.set(doc(firestore, 'agencies', uid), {
            id: uid, name: data.agencyName, managerId: uid,
            email: data.email, phoneNumber: data.phoneNumber,
            headOffice: data.headOffice, country: data.country,
            operatingCities: data.cities, status: 'pending', isVerified: false,
            logoUrl: data.logoUrl || null, createdAt: Timestamp.now()
        });

        batch.set(doc(firestore, 'fleet', uid), {
            id: uid, ...data.fleet, updatedAt: Timestamp.now()
        });

        batch.set(doc(firestore, 'wallets', uid), {
            uid, id: uid, balance: 0, points: 0, role: "agency", createdAt: Timestamp.now()
        });

        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * High-Authority Hotel Deployment.
 */
export async function createHotelAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({
            email: data.email, password: data.password, displayName: data.managerName,
        });
        const uid = userRecord.uid;
        const batch = db.batch();

        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, role: "hotel_manager", active: true,
            firstName: data.managerName.split(' ')[0],
            lastName: data.managerName.split(' ').slice(1).join(' '),
            email: data.email, phoneNumber: data.phoneNumber,
            createdAt: Timestamp.now()
        });

        batch.set(db.collection('hotels').doc(uid), {
            id: uid, name: data.hotelName, category: data.category, managerId: uid,
            email: data.email, phoneNumber: data.phoneNumber, address: data.address,
            status: 'active', isVerified: false, photoUrl: data.photoUrl || null,
            createdAt: Timestamp.now()
        });

        batch.set(db.collection('wallets').doc(uid), {
            uid, id: uid, balance: 0, points: 0, role: "hotel", createdAt: Timestamp.now()
        });

        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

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
            if (pData.availability !== 'available') throw new Error(`Partner is currently occupied.`);

            const userSnap = await tx.get(db.collection('users').doc(mData.userId));
            const userData = userSnap.data() || {};

            const chatRef = db.collection('chats').doc();
            tx.set(chatRef, {
                id: chatRef.id,
                participants: [mData.userId, partnerId],
                participantsData: {
                    [mData.userId]: { name: `${userData.firstName || 'User'} ${userData.lastName || ''}`.trim(), role: 'user', avatarUrl: userData.photoURL || '' },
                    [partnerId]: { name: `${pData.firstName} ${pData.lastName}`, role: missionType === 'ride' ? 'driver' : 'agent', avatarUrl: pData.photoUrl || pData.profileImageUrl || '' }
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
        return { success: false, error: error.message };
    }
}

export async function updateMissionStatusAction(type: string, id: string, status: string) {
    const db = getDb();
    if (!db) return { success: false, error: "Database offline." };

    const collMap: any = { ride: 'rides', parcel: 'parcels', food: 'food_orders', handyman: 'handyman_jobs', nanny: 'nanny_jobs', hotel: 'hotel_bookings' };
    const collectionName = collMap[type];
    if (!collectionName) return { success: false, error: "Invalid type." };

    const missionRef = db.collection(collectionName).doc(id);

    try {
        if (status === 'cancelled') {
            const missionTypeCapitalized = type.charAt(0).toUpperCase() + type.slice(1) as 'Ride' | 'Parcel' | 'Food';
            if (['ride', 'parcel', 'food'].includes(type)) {
                return await cancelMissionAndRefund({ missionId: id, missionType: missionTypeCapitalized });
            }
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
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: `${data.firstName} ${data.lastName}` });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), { uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber || '', role: 'user', createdAt: Timestamp.now() });
        batch.set(db.collection('wallets').doc(uid), { uid, id: uid, balance: 0, points: 0, role: 'user', createdAt: Timestamp.now() });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function createDriverAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: `${data.firstName} ${data.lastName}` });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), { uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'driver', createdAt: Timestamp.now() });
        batch.set(db.collection('drivers').doc(uid), { id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, vehicleDetails: data.vehicleDetails, rating: 5.0, totalTrips: 0, isVerified: false, isOnline: false, availability: 'offline', createdAt: Timestamp.now() });
        batch.set(db.collection('wallets').doc(uid), { uid, id: uid, balance: 0, points: 0, role: 'driver', createdAt: Timestamp.now() });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function createAgentAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: `${data.firstName} ${data.lastName}` });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), { uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'agent', createdAt: Timestamp.now() });
        batch.set(db.collection('agents').doc(uid), { id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, vehicleDetails: data.vehicleDetails, rating: 5.0, totalTrips: 0, isVerified: false, isOnline: false, availability: 'offline', createdAt: Timestamp.now() });
        batch.set(db.collection('wallets').doc(uid), { uid, id: uid, balance: 0, points: 0, role: 'agent', createdAt: Timestamp.now() });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function createInfluencerAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: data.name });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), { uid, id: uid, firstName: data.name.split(' ')[0], lastName: data.name.split(' ').slice(1).join(' '), email: data.email, phoneNumber: data.phoneNumber, role: 'influencer', createdAt: Timestamp.now() });
        batch.set(db.collection('influencers').doc(uid), { id: uid, name: data.name, email: data.email, phoneNumber: data.phoneNumber, revenue: 0, balance: 0, promoCodesUsed: 0, createdAt: Timestamp.now() });
        batch.set(db.collection('wallets').doc(uid), { uid, id: uid, balance: 0, points: 0, role: 'influencer', createdAt: Timestamp.now() });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function createHandymanAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: `${data.firstName} ${data.lastName}` });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), { uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'handyman', createdAt: Timestamp.now() });
        batch.set(db.collection('handymen').doc(uid), { id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, specialty: data.specialty, ratePerHour: data.ratePerHour, rating: 5.0, jobsCompleted: 0, isVerified: false, isOnline: false, createdAt: Timestamp.now() });
        batch.set(db.collection('wallets').doc(uid), { uid, id: uid, balance: 0, points: 0, role: 'handyman', createdAt: Timestamp.now() });
        await batch.commit();
        return { success: true, uid };
    } catch (error: any) { return { success: false, error: error.message }; }
}

export async function createNannyAction(data: any) {
    const auth = getAuth();
    const db = getDb();
    if (!auth || !db) return { success: false, error: "Services offline." };

    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: `${data.firstName} ${data.lastName}` });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), { uid, id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, role: 'nanny', createdAt: Timestamp.now() });
        batch.set(db.collection('nannies').doc(uid), { id: uid, firstName: data.firstName, lastName: data.lastName, email: data.email, phoneNumber: data.phoneNumber, serviceType: data.serviceType, ratePerHour: data.ratePerHour, rating: 5.0, jobsCompleted: 0, isVerified: false, isOnline: false, createdAt: Timestamp.now() });
        batch.set(db.collection('wallets').doc(uid), { uid, id: uid, balance: 0, points: 0, role: 'nanny', createdAt: Timestamp.now() });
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
    if (!db) return { success: false, error: "Database offline." };
    try { await db.collection(collection).doc(id).update({ ...data, updatedAt: Timestamp.now(), lastModifiedBy: 'admin_node' }); return { success: true }; }
    catch (error: any) { return { success: false, error: error.message }; }
}

export async function adminUpdateUserAuth(uid: string, data: any) {
    const auth = getAuth();
    if (!auth) return { success: false, error: "Auth offline." };
    try { await auth.updateUser(uid, data); return { success: true }; }
    catch (error: any) { return { success: false, error: error.message }; }
}

export async function adminAdjustWalletAction(userId: string, data: { balance: number, points: number, reason: string }) {
    const db = getDb();
    if (!db) return { success: false, error: "Database offline." };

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
    if (!db) return { success: false, error: "Database offline." };

    try {
        const [usersSnap, ridesSnap, ordersSnap, vendorsSnap] = await Promise.all([
            db.collection('users').get(),
            db.collection('rides').where('status', '==', 'completed').get(),
            db.collection('food_orders').where('status', '==', 'delivered').get(),
            db.collection('vendors').get()
        ]);
        let totalRevenue = 0;
        ridesSnap.forEach(doc => { totalRevenue += (doc.data().fare || 0); });
        ordersSnap.forEach(doc => { totalRevenue += (doc.data().totalAmount || 0); });
        return { success: true, stats: { totalRevenue, totalUsers: usersSnap.size, totalMissions: ridesSnap.size + ordersSnap.size, totalVendors: vendorsSnap.size } };
    } catch (error: any) { return { success: false, error: error.message }; }
}

/**
 * High-Authority Asset Verification Protocols.
 */
export async function adminApproveAsset(id: string) {
    return adminUpdateDocument('system_assets', id, { status: 'approved' });
}

export async function adminRejectAsset(id: string, reason: string) {
    return adminUpdateDocument('system_assets', id, { status: 'rejected', rejectionReason: reason });
}

/**
 * Generic High-Authority Document Purge.
 */
export async function adminDeleteDocument(collection: string, id: string) {
    const db = getDb();
    if (!db) return { success: false, error: "Database offline." };
    try {
        await db.collection(collection).doc(id).delete();
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
