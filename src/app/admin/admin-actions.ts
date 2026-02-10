'use server';
/**
 * @fileOverview Privileged Administrative Operations Manifest.
 * Uses the Firebase Admin SDK to perform high-authority operations
 * that bypass client-side security rules for all system functions.
 */

import { getAuth, getDb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';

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
        // 1. Create Auth Identity
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: data.managerName,
        });

        const uid = userRecord.uid;
        const batch = db.batch();

        const [firstName, ...lastNameParts] = data.managerName.split(' ');
        const lastName = lastNameParts.join(' ');

        // 2. Identity Node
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

        // 3. Agency Node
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

        // 4. Wallet Node
        batch.set(db.collection('wallets').doc(uid), {
            id: uid,
            uid: uid,
            role: "agency",
            balance: 0,
            points: 0,
            currency: "XAF",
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
        
        // Scrub role-specific profiles
        batch.delete(db.collection('drivers').doc(userId));
        batch.delete(db.collection('agents').doc(userId));
        batch.delete(db.collection('vendors').doc(userId));
        batch.delete(db.collection('agencies').doc(userId));

        await batch.commit();
        await auth.deleteUser(userId);

        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Wrapper for the universal refund protocol.
 */
export async function refundMissionAction(missionId: string, type: 'Ride' | 'Parcel' | 'Food', reason: string) {
    return cancelMissionAndRefund({ missionId, missionType: type, reason });
}

/**
 * Forces a status update on any mission node via privileged override.
 */
export async function updateMissionStatusAction(type: 'ride' | 'parcel' | 'food', id: string, status: string) {
    const db = getDb();
    const collection = type === 'ride' ? 'rides' : (type === 'parcel' ? 'parcels' : 'food_orders');
    
    try {
        await db.collection(collection).doc(id).update({
            status,
            updatedAt: Timestamp.now(),
            statusLastChangedBy: 'admin_terminal'
        });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Confirm cash collection and initialize partner payouts.
 */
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
