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
 * Approves a system asset manifest.
 */
export async function adminApproveAsset(assetId: string) {
    const db = getDb();
    try {
        await db.collection('system_assets').doc(assetId).update({
            status: 'approved',
            reviewedAt: Timestamp.now(),
            reviewedBy: 'system_admin'
        });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Rejects a system asset manifest.
 */
export async function adminRejectAsset(assetId: string, reason: string) {
    const db = getDb();
    try {
        await db.collection('system_assets').doc(assetId).update({
            status: 'rejected',
            rejectionReason: reason,
            reviewedAt: Timestamp.now(),
            reviewedBy: 'system_admin'
        });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Creates a standard user account atomically.
 */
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
        const batch = db.batch();

        batch.set(db.collection('users').doc(uid), {
            id: uid,
            uid: uid,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber || '',
            role: data.role || 'user',
            active: true,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('wallets').doc(uid), {
            id: uid,
            uid: uid,
            role: data.role || "user",
            balance: 0,
            points: 0,
            currency: "₣",
            status: "active",
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
        });

        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Creates a Mobility Pilot account atomically.
 */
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
            id: uid,
            uid: uid,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            role: 'driver',
            active: true,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('drivers').doc(uid), {
            id: uid,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            vehicleDetails: data.vehicleDetails,
            isOnline: false,
            isVerified: true,
            availability: 'offline',
            accountStatus: 'active',
            rating: 5.0,
            totalTrips: 0,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('wallets').doc(uid), {
            id: uid,
            uid: uid,
            role: "driver",
            balance: 0,
            points: 0,
            currency: "₣",
            status: "active",
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
        });

        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Creates a Logistics Agent account atomically.
 */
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
            id: uid,
            uid: uid,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            role: 'agent',
            active: true,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('agents').doc(uid), {
            id: uid,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            vehicleDetails: data.vehicleDetails,
            isOnline: false,
            isVerified: true,
            availability: 'offline',
            accountStatus: 'active',
            rating: 5.0,
            totalTrips: 0,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('wallets').doc(uid), {
            id: uid,
            uid: uid,
            role: "agent",
            balance: 0,
            points: 0,
            currency: "₣",
            status: "active",
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
        });

        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Creates an Influencer account atomically.
 */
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
            id: uid,
            uid: uid,
            firstName: data.name.split(' ')[0],
            lastName: data.name.split(' ').slice(1).join(' ') || '',
            email: data.email,
            phoneNumber: data.phoneNumber || '',
            role: 'influencer',
            active: true,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('influencers').doc(uid), {
            id: uid,
            name: data.name,
            phoneNumber: data.phoneNumber || '',
            revenue: 0,
            promoCodesUsed: 0,
            balance: 0,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('wallets').doc(uid), {
            id: uid,
            uid: uid,
            role: "influencer",
            balance: 0,
            points: 0,
            currency: "₣",
            status: "active",
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
        });

        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Creates a Handyman account atomically.
 */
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
            id: uid,
            uid: uid,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            role: 'handyman',
            active: true,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('handymen').doc(uid), {
            id: uid,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            specialty: data.specialty,
            ratePerHour: Number(data.ratePerHour),
            location: {
                latitude: Number(data.latitude),
                longitude: Number(data.longitude)
            },
            address: data.address,
            isVerified: false,
            isTopRated: false,
            jobsCompleted: 0,
            rating: 5.0,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('wallets').doc(uid), {
            id: uid,
            uid: uid,
            role: "handyman",
            balance: 0,
            points: 0,
            currency: "₣",
            status: "active",
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
        });

        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Creates a Nanny account atomically.
 */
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
            id: uid,
            uid: uid,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            role: 'nanny',
            active: true,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('nannies').doc(uid), {
            id: uid,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            serviceType: data.serviceType, // nanny, cleaning, both
            ratePerHour: Number(data.ratePerHour),
            location: {
                latitude: Number(data.latitude),
                longitude: Number(data.longitude)
            },
            address: data.address,
            isVerified: false,
            jobsCompleted: 0,
            rating: 5.0,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('wallets').doc(uid), {
            id: uid,
            uid: uid,
            role: "nanny",
            balance: 0,
            points: 0,
            currency: "₣",
            status: "active",
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
        });

        await batch.commit();
        return { success: true, uid };
    } catch (error: any) {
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
 * Generic high-authority document deletion.
 */
export async function adminDeleteDocument(collection: string, id: string) {
    const db = getDb();
    try {
        await db.collection(collection).doc(id).delete();
        return { success: true };
    } catch (error: any) {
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
 * Retrieves global platform metrics using the Admin SDK.
 */
export async function getAdminDashboardStats() {
    const db = getDb();
    try {
        const usersSnap = await db.collection('users').get();
        const ridesSnap = await db.collection('rides').where('status', '==', 'completed').get();
        const ordersSnap = await db.collection('food_orders').where('status', '==', 'delivered').get();
        const vendorsSnap = await db.collection('vendors').get();

        let totalRevenue = 0;
        ridesSnap.forEach(doc => totalRevenue += (doc.data().fare || 0));
        ordersSnap.forEach(doc => totalRevenue += (doc.data().totalAmount || 0));

        return {
            success: true,
            stats: {
                totalRevenue,
                totalUsers: usersSnap.size - 1, // Exclude _init
                totalMissions: ridesSnap.size + ordersSnap.size,
                totalVendors: vendorsSnap.size - 1,
            }
        };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Initializes a new Agency node and creates the Manager's account atomically.
 */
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
        const [firstName, ...lastNameParts] = data.managerName.split(' ');
        const lastName = lastNameParts.join(' ');

        batch.set(db.collection('users').doc(uid), {
            id: uid,
            uid: uid,
            firstName,
            lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            role: 'agency_manager',
            active: true,
            managedAgencyId: uid,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('agencies').doc(uid), {
            id: uid,
            name: data.agencyName,
            managerId: uid,
            email: data.email,
            phoneNumber: data.phoneNumber,
            headOffice: data.headOffice,
            country: data.country,
            operatingCities: data.cities,
            fleet: data.fleet,
            logoUrl: data.logoUrl || null,
            status: 'active',
            isVerified: true,
            createdAt: Timestamp.now(),
        });

        batch.set(db.collection('wallets').doc(uid), {
            id: uid,
            uid: uid,
            role: "agency",
            balance: 0,
            points: 0,
            currency: "₣",
            status: "active",
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
        });

        await batch.commit();
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Terminal deletion of a user account and all associated data clusters.
 */
export async function deleteUserAction(userId: string) {
    const auth = getAuth();
    const db = getDb();

    try {
        const batch = db.batch();
        batch.delete(db.collection('users').doc(userId));
        batch.delete(db.collection('wallets').doc(userId));
        batch.delete(db.collection('drivers').doc(userId));
        batch.delete(db.collection('agents').doc(userId));
        batch.delete(db.collection('vendors').doc(userId));
        batch.delete(db.collection('agencies').doc(userId));
        batch.delete(db.collection('handymen').doc(userId));
        batch.delete(db.collection('nannies').doc(userId));
        batch.delete(db.collection('influencers').doc(userId));

        await batch.commit();
        await auth.deleteUser(userId);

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

export async function updateMissionStatusAction(type: 'ride' | 'parcel' | 'food' | 'handyman' | 'nanny', id: string, status: string) {
    const collMap = {
        ride: 'rides',
        parcel: 'parcels',
        food: 'food_orders',
        handyman: 'handyman_jobs',
        nanny: 'nanny_jobs'
    };
    return adminUpdateDocument(collMap[type], id, { status });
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
