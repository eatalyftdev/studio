'use server';
import { ApiResponse } from '@/types/api';
/**
 * @fileOverview Universal Administrative Command Hub.
 * Optimized to perform all transaction reads before writes.
 * Implements Atomic Multi-Split ratios for all ecosystem roles.
 */

import * as admin from 'firebase-admin';
import type { UpdateRequest } from 'firebase-admin/auth';
import { Timestamp, FieldValue, Transaction, QueryDocumentSnapshot, QuerySnapshot, DocumentSnapshot, Query } from 'firebase-admin/firestore';
import { getAuth, getDb } from '@/ai/firebase';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';

const ADMIN_UID = process.env.ADMIN_UID || '';
const SUPER_ADMIN_EMAIL = process.env.SUPER_ADMIN_EMAIL || '';

interface DispatchData { email: string; password: string; name?: string; }
interface AccountantData { email: string; password: string; name: string; }
interface AgencyData { 
  email: string; password: string; agencyName: string; logoUrl?: string;
  managerName?: string; phoneNumber?: string; headOffice?: string; country?: string;
  cities?: string[];
  fleet?: { bus75?: number; bus65?: number; bus50?: number; bus30?: number; bus18?: number; };
}
interface HotelData { email: string; password: string; hotelName: string; photoUrl?: string; }
interface UserData { email: string; password: string; name?: string; }
interface VehicleDetails { type: string; model?: string; licensePlate?: string; }
interface DriverData { email: string; password: string; name?: string; firstName?: string; lastName?: string; phoneNumber?: string; vehicleDetails?: VehicleDetails; }
interface AgentData { email: string; password: string; name?: string; firstName?: string; lastName?: string; phoneNumber?: string; vehicleDetails?: VehicleDetails; }
interface InfluencerData { email: string; password: string; name: string; }
interface HandymanData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  specialty: string;
  ratePerHour: number;
  address: string;
  latitude: number;
  longitude: number;
  profileImageUrl?: string;
  documents?: string[];
}
interface NannyData {
  email: string;
  password: string;
  serviceType: string;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  ratePerHour?: number;
  address?: string;
  latitude?: number;
  longitude?: number;
  profileImageUrl?: string;
  documents?: string[];
  [key: string]: any;
}
interface AssignPayload { missionId: string; missionType: string; partnerId: string; }

/* ========================================================
   🔐 SUPER ADMIN BOOTSTRAP
   Creates the Firestore document for the super admin user.
   Call once from the admin panel — bypasses all rules.
======================================================== */
export async function bootstrapSuperAdminAction() {
    const db = getDb();
    if (!db) return { success: false, error: 'Database offline' };
    try {
        await db.collection('admins').doc(ADMIN_UID).set({
            id: ADMIN_UID,
            email: SUPER_ADMIN_EMAIL,
            displayName: 'Super Administrator',
            role: 'super_admin',
            permissions: ['*'],
            isSuperAdmin: true,
            createdAt: Timestamp.now(),
            createdBy: ADMIN_UID,
        }, { merge: true });
        await db.collection('users').doc(ADMIN_UID).set({
            uid: ADMIN_UID,
            id: ADMIN_UID,
            email: SUPER_ADMIN_EMAIL,
            displayName: 'Super Administrator',
            role: 'admin',
        }, { merge: true });
        return { success: true };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

/* ========================================================
   👤 ADMIN ROLE MANAGEMENT
======================================================== */
export async function createAdminAction(data: {
    email: string;
    password: string;
    displayName: string;
    role: 'super_admin' | 'admin';
    permissions: string[];
    createdBy: string;
}) {
    const authAdmin = getAuth();
    const db = getDb();
    if (!authAdmin || !db) return { success: false, error: 'Admin SDK offline' };
    try {
        const userRecord = await authAdmin.createUser({
            email: data.email,
            password: data.password,
            displayName: data.displayName,
        });
        const uid = userRecord.uid;
        const batch = db.batch();
        batch.set(db.collection('admins').doc(uid), {
            id: uid,
            email: data.email,
            displayName: data.displayName,
            role: data.role,
            permissions: data.role === 'super_admin' ? ['*'] : data.permissions,
            isSuperAdmin: data.role === 'super_admin',
            createdAt: Timestamp.now(),
            createdBy: data.createdBy,
        });
        batch.set(db.collection('users').doc(uid), {
            uid,
            id: uid,
            email: data.email,
            displayName: data.displayName,
            role: 'admin',
            createdAt: Timestamp.now(),
        });
        await batch.commit();
        return { success: true, uid };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

export async function updateAdminPermissionsAction(uid: string, permissions: string[], role?: string) {
    const db = getDb();
    if (!db) return { success: false, error: 'Database offline' };
    if (uid === ADMIN_UID) return { success: false, error: 'Cannot modify the super admin.' };
    try {
        const updates: { permissions: string[]; updatedAt: Timestamp; role?: string; isSuperAdmin?: boolean } = { permissions, updatedAt: Timestamp.now() };
        if (role) { updates.role = role; updates.isSuperAdmin = role === 'super_admin'; }
        await db.collection('admins').doc(uid).update(updates);
        return { success: true };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

export async function deleteAdminAction(uid: string) {
    const authAdmin = getAuth();
    const db = getDb();
    if (!authAdmin || !db) return { success: false, error: 'Admin SDK offline' };
    if (uid === ADMIN_UID) return { success: false, error: 'Cannot delete the super admin.' };
    try {
        await authAdmin.deleteUser(uid).catch(() => {});
        await db.collection('admins').doc(uid).delete();
        await db.collection('users').doc(uid).delete().catch(() => {});
        return { success: true };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

export async function listAdminsAction() {
    const db = getDb();
    if (!db) return { success: false, admins: [], error: 'Database offline' };
    try {
        const snap = await db.collection('admins').orderBy('createdAt', 'desc').get();
        const admins = snap.docs.map((d) => {
            const data = d.data();
            return {
                id: d.id,
                email: data.email || '',
                displayName: data.displayName || '',
                role: data.role || 'admin',
                permissions: data.permissions || [],
                isSuperAdmin: data.isSuperAdmin || false,
                createdAt: data.createdAt?._seconds ? new Date(data.createdAt._seconds * 1000).toISOString() : null,
                createdBy: data.createdBy || '',
            };
        });
        return { success: true, admins };
    } catch (e: any) {
        return { success: false, admins: [], error: e.message };
    }
}

export async function refundMissionAction(missionId: string, missionType: 'Ride' | 'Parcel' | 'Food', reason?: string) {
    return cancelMissionAndRefund({ missionId, missionType, reason: reason || 'Administrative termination' });
}

/**
 * High-Authority Settlement Protocol.
 * Triggers the identical yield split logic as the API nodes.
 */
export async function settleMissionAction(missionId: string, type: 'ride' | 'food' | 'parcel' | 'handyman' | 'nanny' | 'bus' | 'hotel') {
    const db = getDb();
    if (!db) return { success: false, error: "Database offline" };

    const collectionMap: Record<string, string> = {
        ride: 'rides', food: 'food_orders', parcel: 'parcels',
        handyman: 'handyman_jobs', nanny: 'nanny_jobs', bus: 'bus', hotel: 'hotel_bookings'
    };

    const collectionName = collectionMap[(type || '').toLowerCase()] || type;
    const docRef = db.collection(collectionName).doc(missionId);

    try {
        await db.runTransaction(async (tx: Transaction) => {
            // 1. READS
            const sSnap = await tx.get(docRef);
            if (!sSnap.exists) throw new Error("Manifest not found.");
            const sData = sSnap.data()!;

            const promoRef = sData.promoId ? db.collection('promo_codes').doc(sData.promoId) : null;
            const promoSnap = promoRef ? await tx.get(promoRef) : null;

            const totalAmount = Number(sData.totalAmount || sData.fare || sData.price || sData.totalCost || sData.estimatedCost || 0);
            const discountAmount = Number(sData.discount || sData.discountAmount || 0);

            // 2. WRITES
            tx.update(docRef, { status: type === 'food' || type === 'parcel' ? 'delivered' : 'completed', paymentStatus: 'paid', completedAt: FieldValue.serverTimestamp() });

            // Influencer Split (65/35)
            if (promoSnap?.exists && discountAmount > 0) {
                const promoData = promoSnap.data();
                if (promoData?.creatorId && promoData.creatorId !== 'none') {
                    const influencerId = promoData.creatorId;
                    const adminCommission = Math.round(discountAmount * 0.35);
                    const influencerYield = discountAmount - adminCommission;
                    
                    tx.update(db.collection('influencers').doc(influencerId), { 
                        revenue: FieldValue.increment(influencerYield), 
                        balance: FieldValue.increment(influencerYield), 
                        promoCodesUsed: FieldValue.increment(1),
                        lastActivity: FieldValue.serverTimestamp() 
                    });
                    tx.set(db.collection('wallets').doc(influencerId), { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                    tx.set(db.collection('wallets').doc(ADMIN_UID), { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                }
            }

            // Partner Yield Splits
            let mainYield = 0;
            let secondaryYield = 0;
            const partnerId = sData.driverId || sData.agentId || sData.handymanId || sData.nannyId || sData.vendorId || sData.hotelId || sData.agencyId;

            if (type === 'ride' || type === 'parcel') mainYield = Math.floor(totalAmount * 0.75);
            else if (type === 'handyman' || type === 'nanny') mainYield = Math.floor(totalAmount * 0.95);
            else if (type === 'bus' || type === 'hotel') mainYield = totalAmount;
            else if (type === 'food') {
                const menuSubtotal = sData.items?.reduce((acc: number, item: { price: number; quantity?: number }) => acc + (item.price * (item.quantity || 1)), 0) || 0;
                const deliveryFee = sData.deliveryFee || (totalAmount - menuSubtotal);
                secondaryYield = menuSubtotal;
                mainYield = Math.floor(deliveryFee * 0.75);
                
                if (sData.vendorId) tx.set(db.collection('wallets').doc(sData.vendorId), { balance: FieldValue.increment(secondaryYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
            }

            if (partnerId && mainYield > 0) {
                tx.set(db.collection('wallets').doc(partnerId), { balance: FieldValue.increment(mainYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                const partnerColl = type === 'ride' ? 'drivers' : 'agents';
                tx.update(db.collection(partnerColl).doc(partnerId), { availability: 'available', currentJobId: null });
            }
        });
        return { success: true };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

export async function collectCashPaymentAction(type: string, id: string, collectedBy: string) {
    const validTypes = ['ride', 'food', 'parcel', 'handyman', 'nanny', 'bus', 'hotel'] as const;
    type MissionType = typeof validTypes[number];
    const missionType: MissionType = validTypes.includes(type as MissionType) ? (type as MissionType) : 'ride';
    return settleMissionAction(id, missionType);
}

export async function exportTransactionsCSVAction() {
    const db = getDb();
    if (!db) return { success: false };
    const { Parser } = await import('json2csv');
    const snap = await db.collection('transactions').orderBy('transactionDate', 'desc').limit(1000).get();
    const rows = snap.docs.map((doc) => ({ Reference: doc.id, Amount: doc.data().amount, Status: doc.data().status }));
    return { success: true, csv: new Parser({ fields: ['Reference', 'Amount', 'Status'] }).parse(rows) };
}

export async function createDispatchAction(data: DispatchData) {
    const auth = getAuth(); const db = getDb();
    if (!auth || !db) return { success: false, error: 'Database offline' };
    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password });
        await db.collection('users').doc(userRecord.uid).set({ uid: userRecord.uid, role: 'dispatch', email: data.email, createdAt: Timestamp.now() });
        return { success: true, data: { uid: userRecord.uid } };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

export async function createAccountantAction(data: AccountantData) {
    const auth = getAuth(); const db = getDb();
    if (!auth || !db) return { success: false, error: 'Database offline' };
    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: data.name });
        const uid = userRecord.uid;
        const batch = db.batch();
        
        // Identity Node
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, role: 'accountant', email: data.email, 
            firstName: data.name.split(' ')[0], 
            lastName: data.name.split(' ').slice(1).join(' ') || '',
            createdAt: Timestamp.now() 
        });
        
        // Accountant Registry Node
        batch.set(db.collection('accountants').doc(uid), {
            id: uid, email: data.email, name: data.name, createdAt: Timestamp.now()
        });
        
        await batch.commit();
        return { success: true, data: { uid } };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

export async function createAgencyAction(data: AgencyData) {
    const auth = getAuth(); const db = getDb();
    if (!auth || !db) return { success: false, error: 'Database offline' };
    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: data.managerName || data.agencyName,
        });
        await db.collection('agencies').doc(userRecord.uid).set({
            id: userRecord.uid,
            name: data.agencyName,
            email: data.email,
            phoneNumber: data.phoneNumber || '',
            headOffice: data.headOffice || '',
            country: data.country || 'Cameroon',
            operatingCities: data.cities || [],
            logoUrl: data.logoUrl || null,
            managerId: userRecord.uid,
            managerName: data.managerName || '',
            fleet: data.fleet || { bus75: 0, bus65: 0, bus50: 0, bus30: 0, bus18: 0 },
            isVerified: false,
            status: 'pending',
            createdAt: Timestamp.now(),
        });
        await db.collection('users').doc(userRecord.uid).set({
            id: userRecord.uid,
            uid: userRecord.uid,
            firstName: (data.managerName || '').split(' ')[0] || data.agencyName,
            lastName: (data.managerName || '').split(' ').slice(1).join(' ') || '',
            email: data.email,
            phoneNumber: data.phoneNumber || '',
            role: 'agency_manager',
            managedAgencyId: userRecord.uid,
            createdAt: Timestamp.now(),
        });
        return { success: true, data: { uid: userRecord.uid } };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

export async function createHotelAction(data: HotelData) {
    const auth = getAuth(); const db = getDb();
    if (!auth || !db) return { success: false, error: 'Database offline' };
    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password });
        const uid = userRecord.uid;
        const now = Timestamp.now();
        const batch = db.batch();
        batch.set(db.collection('hotels').doc(uid), {
            id: uid, name: data.hotelName, email: data.email,
            photoUrl: data.photoUrl || null, status: 'active',
            isVerified: false, createdAt: now,
        }, { merge: true });
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, role: 'hotel', active: true,
            status: 'active', email: data.email,
            wallet: { balance: 0, currency: 'XAF' }, createdAt: now,
        }, { merge: true });
        batch.set(db.collection('wallets').doc(uid), {
            uid, role: 'hotel', balance: 0, points: 0,
            currency: '₣', status: 'active', createdAt: now, updatedAt: now,
        }, { merge: true });
        await batch.commit();
        return { success: true, data: { uid } };
    } catch (e) {
        console.error('[createHotelAction]', e);
        return { success: false, error: (e as Error).message };
    }
}

export async function adminAssignMissionAction(payload: AssignPayload) {
    const db = getDb(); if (!db) return { success: false, error: 'db offline' };
    const { missionId, missionType, partnerId } = payload;

    const isRide = missionType === 'ride';
    const collectionName = isRide ? 'rides' : missionType === 'food' ? 'food_orders' : 'parcels';
    const partnerCollection = isRide ? 'drivers' : 'agents';
    const partnerField = isRide ? 'driverId' : 'agentId';
    const newStatus = isRide ? 'matched' : 'assigned';

    await db.runTransaction(async (tx: Transaction) => {
        const missionRef = db.collection(collectionName).doc(missionId);
        const partnerRef = db.collection(partnerCollection).doc(partnerId);
        const reqQuery = isRide
            ? db.collection('driver_requests').where('rideId', '==', missionId)
            : null;

        // ── All reads first (Firestore read-before-write rule) ──────────
        const [missionSnap, partnerSnap] = await Promise.all([
            tx.get(missionRef),
            tx.get(partnerRef)
        ]);
        
        const existingReqsSnap = reqQuery ? await tx.get(reqQuery) : null;

        if (!missionSnap.exists) throw new Error('Mission not found');

        // ── All writes ──────────────────────────────────────────────────
        tx.update(missionRef, {
            [partnerField]: partnerId,
            status: newStatus,
            updatedAt: Timestamp.now(),
        });

        tx.update(partnerRef, {
            availability: 'busy',
            currentJobId: missionId,
            updatedAt: Timestamp.now(),
        });

        if (isRide && existingReqsSnap) {
            (existingReqsSnap as QuerySnapshot).docs.forEach((d) =>
                tx.update(d.ref, { status: d.data().driverId === partnerId ? 'accepted' : 'expired', updatedAt: Timestamp.now() })
            );

            if (existingReqsSnap.empty) {
                const newReqRef = db.collection('driver_requests').doc();
                tx.set(newReqRef, {
                    rideId: missionId,
                    driverId: partnerId,
                    status: 'accepted',
                    assignedByAdmin: true,
                    createdAt: Timestamp.now(),
                    updatedAt: Timestamp.now(),
                });
            }
        }
    });

    return { success: true };
}

export async function updateMissionStatusAction(type: string, id: string, status: string) {
    const db = getDb(); 
    if (!db) return { success: false, error: "Database offline" };
    
    const collectionMap: Record<string, string> = {
        ride: 'rides', food: 'food_orders', parcel: 'parcels',
        handyman: 'handyman_jobs', nanny: 'nanny_jobs', bus: 'bus', hotel: 'hotel_bookings'
    };

    const collectionName = collectionMap[(type || '').toLowerCase()] || type;
    try {
        await db.collection(collectionName).doc(id).update({ 
            status, 
            updatedAt: Timestamp.now() 
        });
        return { success: true };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

export async function createUserAction(data: UserData & { firstName?: string; lastName?: string; phoneNumber?: string; role?: string }) {
    const auth = getAuth(); const db = getDb();
    if (!auth || !db) return { success: false, error: 'Database offline' };
    try {
        const displayName = data.name || `${data.firstName || ''} ${data.lastName || ''}`.trim() || undefined;
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName });
        const uid = userRecord.uid;
        const now = Timestamp.now();
        const role = data.role || 'user';
        const batch = db.batch();
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, role, active: true, status: 'active',
            email: data.email,
            firstName: data.firstName || (displayName?.split(' ')[0]) || '',
            lastName: data.lastName || (displayName?.split(' ').slice(1).join(' ')) || '',
            phoneNumber: data.phoneNumber || '',
            wallet: { balance: 0, currency: 'XAF' },
            createdAt: now,
        }, { merge: true });
        batch.set(db.collection('wallets').doc(uid), {
            uid, role, balance: 0, points: 0, currency: '₣',
            status: 'active', createdAt: now, updatedAt: now,
        }, { merge: true });
        await batch.commit();
        return { success: true, data: { uid } };
    } catch (e) {
        console.error('[createUserAction]', e);
        return { success: false, error: (e as Error).message };
    }
}

export async function createDriverAction(data: DriverData) {
    const auth = getAuth(); const db = getDb();
    if (!auth || !db) return { success: false, error: 'Database offline' };
    try {
        const displayName = data.name || `${data.firstName || ''} ${data.lastName || ''}`.trim() || undefined;
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName });
        const uid = userRecord.uid;
        const now = Timestamp.now();
        const firstName = data.firstName || displayName?.split(' ')[0] || '';
        const lastName = data.lastName || displayName?.split(' ').slice(1).join(' ') || '';
        const batch = db.batch();
        batch.set(db.collection('drivers').doc(uid), {
            id: uid, firstName, lastName, email: data.email,
            phoneNumber: data.phoneNumber || '',
            vehicleDetails: data.vehicleDetails || { type: 'car', model: '', licensePlate: '' },
            accountStatus: 'active', isOnline: false,
            rating: 5.0, totalTrips: 0, isVerified: false,
            createdAt: now, updatedAt: now,
        }, { merge: true });
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, role: 'driver', active: true, status: 'active',
            firstName, lastName, email: data.email,
            phoneNumber: data.phoneNumber || '',
            wallet: { balance: 0, currency: 'XAF' }, createdAt: now,
        }, { merge: true });
        batch.set(db.collection('wallets').doc(uid), {
            uid, role: 'driver', balance: 0, points: 0,
            currency: '₣', status: 'active', createdAt: now, updatedAt: now,
        }, { merge: true });
        await batch.commit();
        return { success: true, data: { uid } };
    } catch (e) {
        console.error('[createDriverAction]', e);
        return { success: false, error: (e as Error).message };
    }
}

export async function createAgentAction(data: AgentData) {
    const auth = getAuth(); const db = getDb();
    if (!auth || !db) return { success: false, error: 'Database offline' };
    try {
        const displayName = data.name || `${data.firstName || ''} ${data.lastName || ''}`.trim() || undefined;
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName });
        const uid = userRecord.uid;
        const now = Timestamp.now();
        const firstName = data.firstName || displayName?.split(' ')[0] || '';
        const lastName = data.lastName || displayName?.split(' ').slice(1).join(' ') || '';
        const batch = db.batch();
        batch.set(db.collection('agents').doc(uid), {
            id: uid, firstName, lastName, email: data.email,
            phoneNumber: data.phoneNumber || '',
            accountStatus: 'active', isOnline: false,
            rating: 5.0, totalDeliveries: 0, isVerified: false,
            createdAt: now, updatedAt: now,
        }, { merge: true });
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, role: 'agent', active: true, status: 'active',
            firstName, lastName, email: data.email,
            phoneNumber: data.phoneNumber || '',
            wallet: { balance: 0, currency: 'XAF' }, createdAt: now,
        }, { merge: true });
        batch.set(db.collection('wallets').doc(uid), {
            uid, role: 'agent', balance: 0, points: 0,
            currency: '₣', status: 'active', createdAt: now, updatedAt: now,
        }, { merge: true });
        await batch.commit();
        return { success: true, data: { uid } };
    } catch (e) {
        console.error('[createAgentAction]', e);
        return { success: false, error: (e as Error).message };
    }
}

export async function createInfluencerAction(data: InfluencerData) {
    const auth = getAuth(); const db = getDb();
    if (!auth || !db) return { success: false, error: 'Database offline' };
    try {
        const userRecord = await auth.createUser({ email: data.email, password: data.password, displayName: data.name });
        const uid = userRecord.uid;
        const now = Timestamp.now();
        const batch = db.batch();
        batch.set(db.collection('influencers').doc(uid), {
            id: uid, name: data.name, email: data.email, revenue: 0, createdAt: now,
        }, { merge: true });
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, role: 'creator', active: true, status: 'active',
            email: data.email, displayName: data.name,
            wallet: { balance: 0, currency: 'XAF' }, createdAt: now,
        }, { merge: true });
        batch.set(db.collection('wallets').doc(uid), {
            uid, role: 'creator', balance: 0, points: 0,
            currency: '₣', status: 'active', createdAt: now, updatedAt: now,
        }, { merge: true });
        await batch.commit();
        return { success: true, data: { uid } };
    } catch (e) {
        console.error('[createInfluencerAction]', e);
        return { success: false, error: (e as Error).message };
    }
}

export async function createHandymanAction(data: HandymanData) {
    const auth = getAuth(); const db = getDb();
    if (!auth || !db) return { success: false, error: 'Database offline' };
    try {
        const userRecord = await auth.createUser({
            email: data.email,
            password: data.password,
            displayName: `${data.firstName} ${data.lastName}`.trim(),
            photoURL: data.profileImageUrl || undefined,
        });
        const uid = userRecord.uid;
        const now = Timestamp.now();
        const batch = db.batch();

        // 1. Full handyman profile in root collection
        batch.set(db.collection('handymen').doc(uid), {
            id: uid,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            specialty: data.specialty,
            ratePerHour: data.ratePerHour,
            address: data.address,
            latitude: data.latitude,
            longitude: data.longitude,
            photoUrl: data.profileImageUrl ?? null,
            documents: data.documents ?? [],
            accountStatus: 'pending_approval',
            isAvailable: false,
            rating: 0,
            totalJobs: 0,
            isVerified: false,
            createdAt: now,
            updatedAt: now,
        });

        // 2. Central user identity doc — required so the session API can read role
        batch.set(db.collection('users').doc(uid), {
            uid,
            role: 'handyman',
            active: true,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            phoneNumber: data.phoneNumber,
            photoURL: data.profileImageUrl ?? null,
            createdAt: now,
        });

        // 3. EataPay settlement wallet
        batch.set(db.collection('wallets').doc(uid), {
            uid,
            role: 'handyman',
            balance: 0,
            points: 0,
            currency: '₣',
            status: 'active',
            createdAt: now,
            updatedAt: now,
        });

        await batch.commit();
        return { success: true, data: { uid } };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

export async function createNannyAction(data: NannyData) {
    const auth = getAuth(); const db = getDb();
    if (!auth || !db) return { success: false, error: 'Database offline' };
    try {
        const displayName = `${data.firstName || ''} ${data.lastName || ''}`.trim() || undefined;
        const userRecord = await auth.createUser({
            email: data.email, password: data.password,
            displayName, photoURL: data.profileImageUrl || undefined,
        });
        const uid = userRecord.uid;
        const now = Timestamp.now();
        const isCleaner = data.serviceType === 'cleaning' || data.serviceType === 'cleaner';
        const roleKey = isCleaner ? 'cleaner' : 'nanny';
        const roleCollection = isCleaner ? 'maids' : 'nannies';
        const batch = db.batch();
        batch.set(db.collection(roleCollection).doc(uid), {
            id: uid,
            firstName: data.firstName || '', lastName: data.lastName || '',
            email: data.email, phoneNumber: data.phoneNumber || '',
            serviceType: data.serviceType,
            ratePerHour: data.ratePerHour || 0,
            address: data.address || '',
            latitude: data.latitude || 0, longitude: data.longitude || 0,
            photoUrl: data.profileImageUrl ?? null,
            documents: data.documents ?? [],
            accountStatus: 'pending_approval', isAvailable: false,
            rating: 0, totalJobs: 0, isVerified: false,
            createdAt: now, updatedAt: now,
        }, { merge: true });
        batch.set(db.collection('users').doc(uid), {
            uid, id: uid, role: roleKey, active: true, status: 'pending',
            firstName: data.firstName || '', lastName: data.lastName || '',
            email: data.email, phoneNumber: data.phoneNumber || '',
            photoURL: data.profileImageUrl ?? null,
            wallet: { balance: 0, currency: 'XAF' }, createdAt: now,
        }, { merge: true });
        batch.set(db.collection('wallets').doc(uid), {
            uid, role: roleKey, balance: 0, points: 0,
            currency: '₣', status: 'active', createdAt: now, updatedAt: now,
        }, { merge: true });
        await batch.commit();
        return { success: true, data: { uid } };
    } catch (e) {
        console.error('[createNannyAction]', e);
        return { success: false, error: (e as Error).message };
    }
}

export async function deleteUserAction(uid: string) {
    const authAdmin = getAuth(); const db = getDb();
    if (!authAdmin || !db) return { success: false, error: 'Admin SDK offline' };
    try {
        let role = 'user';
        try {
            const userSnap = await db.collection('users').doc(uid).get();
            if (userSnap.exists) role = userSnap.data()?.role || 'user';
        } catch {}

        await authAdmin.deleteUser(uid).catch((e: any) => console.warn('[deleteUserAction] auth.deleteUser:', e.message));

        const roleCollectionMap: Record<string, string> = {
            driver: 'drivers', agent: 'agents', handyman: 'handymen',
            nanny: 'nannies', cleaner: 'maids',
            hotel: 'hotels', vendor: 'vendors',
            agency: 'agencies',
            accountant: 'accountants', dispatch: 'dispatchers',
            influencer: 'influencers', creator: 'influencers',
        };
        const roleCollection = roleCollectionMap[role];
        const deletes: Promise<any>[] = [
            db.collection('users').doc(uid).delete().catch(() => {}),
            db.collection('wallets').doc(uid).delete().catch(() => {}),
        ];
        if (roleCollection) deletes.push(db.collection(roleCollection).doc(uid).delete().catch(() => {}));
        await Promise.all(deletes);

        await writeAuditLog({ action: 'user_deleted', actorId: 'admin', targetId: uid, targetType: 'user', details: { role } });
        return { success: true };
    } catch (e: any) {
        console.error('[deleteUserAction]', e);
        return { success: false, error: e.message };
    }
}

export async function suspendUserAction(uid: string, actorId: string = 'admin') {
    const authAdmin = getAuth(); const db = getDb();
    if (!authAdmin || !db) return { success: false, error: 'Admin SDK offline' };
    try {
        await authAdmin.updateUser(uid, { disabled: true });
        await db.collection('users').doc(uid).set({ status: 'suspended', updatedAt: Timestamp.now() }, { merge: true });
        await writeAuditLog({ action: 'user_suspended', actorId, targetId: uid, targetType: 'user' });
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function activateUserAction(uid: string, actorId: string = 'admin') {
    const authAdmin = getAuth(); const db = getDb();
    if (!authAdmin || !db) return { success: false, error: 'Admin SDK offline' };
    try {
        await authAdmin.updateUser(uid, { disabled: false });
        await db.collection('users').doc(uid).set({ status: 'active', updatedAt: Timestamp.now() }, { merge: true });
        await writeAuditLog({ action: 'user_activated', actorId, targetId: uid, targetType: 'user' });
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function adminUpdateDocument(collection: string, id: string, data: Partial<Record<string, any>>) {
    const db = getDb(); if (!db) return { success: false };
    await db.collection(collection).doc(id).update(data);
    return { success: true };
}

export async function adminUpdateUserAuth(uid: string, data: UpdateRequest) {
    const auth = getAuth(); if (!auth) return { success: false };
    await auth.updateUser(uid, data as any);
    return { success: true };
}

export async function adminAdjustWalletAction(userId: string, data: Partial<{ balance: number; stars: number; points: number; [key: string]: any }>) {
    const db = getDb(); if (!db) return { success: false };
    await db.collection('wallets').doc(userId).set(data, { merge: true });
    return { success: true };
}

/**
 * Section 5 — Wallet startup check.
 * Called on login for every role to guarantee a /wallets/{uid} document always exists.
 * Uses merge so the call is idempotent and never overwrites an existing balance.
 */
export async function ensureWalletAction(uid: string, role: string = 'user') {
    const db = getDb();
    if (!db) return { success: false, error: 'Database offline' };
    try {
        const walletRef = db.collection('wallets').doc(uid);
        const snap = await walletRef.get();
        if (!snap.exists) {
            await walletRef.set({
                uid,
                role,
                balance: 0,
                points: 0,
                currency: '₣',
                status: 'active',
                createdAt: Timestamp.now(),
                updatedAt: Timestamp.now(),
            });
        }
        return { success: true };
    } catch (e) {
        console.error('[ensureWalletAction]', e);
        return { success: false, error: (e as Error).message };
    }
}

export async function getAdminDashboardStats() {
    const db = getDb(); if (!db) return { success: false };
    const [users, missions, vendors, pageviews, pwaInstalls, pwaClicks] = await Promise.all([
        db.collection('users').get(),
        db.collection('rides').get(),
        db.collection('vendors').get(),
        db.collection('analytics').doc('pageviews').collection('events').get().catch(() => ({ size: 0 })),
        db.collection('analytics').doc('pwa').collection('events').where('action', '==', 'installed').get().catch(() => ({ size: 0 })),
        db.collection('analytics').doc('pwa').collection('events').where('action', '==', 'button_click').get().catch(() => ({ size: 0 })),
    ]);
    return {
        success: true,
        stats: {
            totalUsers: users.size,
            totalRevenue: 0,
            totalMissions: missions.size,
            totalVendors: vendors.size,
            totalPageViews: (pageviews as QuerySnapshot).size || 0,
            totalPWAInstalls: (pwaInstalls as QuerySnapshot).size || 0,
            totalPWAClicks: (pwaClicks as QuerySnapshot).size || 0,
        }
    };
}

export async function adminApproveAsset(id: string) {
    return adminUpdateDocument('system_assets', id, { status: 'approved' });
}

export async function adminRejectAsset(id: string, reason: string) {
    return adminUpdateDocument('system_assets', id, { status: 'rejected', rejectionReason: reason });
}

export async function adminDeleteDocument(collection: string, id: string) {
    const db = getDb(); if (!db) return { success: false };
    await db.collection(collection).doc(id).delete();
    return { success: true };
}

// ── Fleet Asset Management (nested path: fleet/{agencyId}/assets/{assetId}) ──

export async function adminUpdateFleetAsset(agencyId: string, assetId: string, data: Record<string, any>) {
    const db = getDb(); if (!db) return { success: false };
    try {
        await db.collection('fleet').doc(agencyId).collection('assets').doc(assetId).update({
            ...data,
            updatedAt: Timestamp.now(),
            lastAdminAction: Timestamp.now(),
        });
        return { success: true };
    } catch (err) {
        return { success: false, error: (err as Error).message };
    }
}

export async function adminApproveFleetAsset(agencyId: string, assetId: string) {
    return adminUpdateFleetAsset(agencyId, assetId, { status: 'available', approvedAt: Timestamp.now() });
}

export async function adminRejectFleetAsset(agencyId: string, assetId: string, reason: string) {
    return adminUpdateFleetAsset(agencyId, assetId, { status: 'rejected', rejectionReason: reason, rejectedAt: Timestamp.now() });
}

export async function adminDeleteFleetAsset(agencyId: string, assetId: string) {
    const db = getDb(); if (!db) return { success: false };
    try {
        await db.collection('fleet').doc(agencyId).collection('assets').doc(assetId).delete();
        return { success: true };
    } catch (err) {
        return { success: false, error: (err as Error).message };
    }
}

// Fetch all fleet assets across all agencies with full agency enrichment
// Uses direct fleet collection scan to ensure ONLY fleet assets are returned (not other 'assets' subcollections)
export async function getAllFleetAssetsAction() {
    const db = getDb(); if (!db) return { success: false, assets: [] };
    try {
        // Primary strategy: scan all known agencies from fleet collection directly
        // This is more reliable than collectionGroup('assets') which spans ALL subcollections named 'assets'
        const fleetSnap = await db.collection('fleet').get();
        const agencyCache: Record<string, Partial<AgencyData & { logoUrl?: string; photoUrl?: string; displayName?: string; name?: string }>> = {};
        const assets: (Record<string, any> & { id: string; agencyId: string; agencyName: string; agencyLogo: string | null })[] = [];

        for (const fleetDoc of fleetSnap.docs) {
            const agencyId = fleetDoc.id;
            // Resolve agency name from agencies collection
            if (!agencyCache[agencyId]) {
                try {
                    const agSnap = await db.collection('agencies').doc(agencyId).get();
                    if (agSnap.exists) {
                        agencyCache[agencyId] = agSnap.data() ?? { name: 'Unknown Agency' };
                    } else {
                        // Fallback: check users collection for agency manager display name
                        const userSnap = await db.collection('users').doc(agencyId).get();
                        const userData = userSnap.data();
                        agencyCache[agencyId] = userSnap.exists && userData
                            ? { name: userData.displayName || userData.name || 'Unknown Agency', ...userData }
                            : { name: 'Unknown Agency' };
                    }
                } catch {
                    agencyCache[agencyId] = { name: 'Unknown Agency' };
                }
            }
            // Fetch all assets for this agency
            const assetsSnap = await db.collection('fleet').doc(agencyId).collection('assets')
                .orderBy('createdAt', 'desc').limit(200).get();

            for (const assetDoc of assetsSnap.docs) {
                assets.push({
                    id: assetDoc.id,
                    agencyId,
                    agencyName: agencyCache[agencyId]?.name || agencyCache[agencyId]?.displayName || 'Unknown Agency',
                    agencyLogo: agencyCache[agencyId]?.logoUrl || agencyCache[agencyId]?.photoUrl || null,
                    ...assetDoc.data(),
                });
            }
        }

        // Sort all assets by createdAt descending
        assets.sort((a, b) => {
            const aTime = a.createdAt?._seconds || 0;
            const bTime = b.createdAt?._seconds || 0;
            return bTime - aTime;
        });

        return { success: true, assets };
    } catch (err: any) {
        return { success: false, assets: [], error: err.message };
    }
}

/* ========================================================
   📊 ANALYTICS: SERVICE USAGE & LOCATION BREAKDOWN
======================================================== */
export async function getServiceUsageStatsAction() {
    const db = getDb();
    if (!db) return { success: false, stats: null };
    try {
        const [ridesSnap, foodSnap, parcelsSnap, hotelsSnap, busSnap, handymanSnap, nannySnap] = await Promise.all([
            db.collection('rides').limit(1000).get(),
            db.collection('food_orders').limit(1000).get(),
            db.collection('parcels').limit(1000).get(),
            db.collection('hotel_bookings').limit(1000).get(),
            db.collection('bus').limit(1000).get(),
            db.collection('handyman_jobs').limit(1000).get(),
            db.collection('nanny_jobs').limit(1000).get(),
        ]);
        return {
            success: true,
            stats: {
                rides: ridesSnap.size,
                food: foodSnap.size,
                parcels: parcelsSnap.size,
                hotels: hotelsSnap.size,
                bus: busSnap.size,
                handyman: handymanSnap.size,
                nanny: nannySnap.size,
            }
        };
    } catch (e: any) {
        return { success: false, stats: null, error: e.message };
    }
}

export async function getLocationUsageStatsAction() {
    const db = getDb();
    if (!db) return { success: false, stats: [] };
    const CITIES = ['Yaoundé', 'Douala', 'Bamenda', 'Bafoussam', 'Garoua', 'Maroua', 'Nkongsamba', 'Kumba', 'Bertoua', 'Ebolowa'];
    try {
        const [ridesSnap, foodSnap, parcelsSnap] = await Promise.all([
            db.collection('rides').limit(500).get(),
            db.collection('food_orders').limit(500).get(),
            db.collection('parcels').limit(500).get(),
        ]);
        const cityCount: Record<string, number> = {};
        const extractCity = (addr: string) => {
            if (!addr) return null;
            const lower = addr.toLowerCase();
            return CITIES.find(c => lower.includes(c.toLowerCase())) || null;
        };
        ridesSnap.docs.forEach((d) => {
            const city = extractCity(d.data().pickupAddress || '');
            if (city) cityCount[city] = (cityCount[city] || 0) + 1;
        });
        foodSnap.docs.forEach((d) => {
            const city = extractCity(d.data().deliveryAddress || d.data().pickupAddress || '');
            if (city) cityCount[city] = (cityCount[city] || 0) + 1;
        });
        parcelsSnap.docs.forEach((d) => {
            const city = extractCity(d.data().pickupAddress || d.data().senderAddress || '');
            if (city) cityCount[city] = (cityCount[city] || 0) + 1;
        });
        const total = Object.values(cityCount).reduce((s, v) => s + v, 0) || 1;
        return {
            success: true,
            stats: Object.entries(cityCount)
                .map(([city, count]) => ({ city, count, pct: Math.round((count / total) * 100) }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 8),
        };
    } catch (e) {
        return { success: false, stats: [], error: (e as Error).message };
    }
}

/* ========================================================
   🎫 SUBSCRIPTION PLAN MANAGEMENT
======================================================== */
export async function getSubscriptionPlansAction() {
    const db = getDb();
    if (!db) return { success: false, plans: [] };
    try {
        const snap = await db.collection('subscription_plans').orderBy('price', 'asc').get();
        return {
            success: true,
            plans: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
        };
    } catch (e) {
        return { success: false, plans: [], error: (e as Error).message };
    }
}

export async function saveSubscriptionPlanAction(planData: {
    id?: string;
    name: string;
    description: string;
    price: number;
    ridesPerMonth: number;
    durationDays: number;
    features: string[];
    isActive: boolean;
    badge?: string;
}) {
    const db = getDb();
    if (!db) return { success: false, error: 'Database offline' };
    try {
        const { id, ...data } = planData;
        const payload = { ...data, updatedAt: Timestamp.now() };
        if (id) {
            await db.collection('subscription_plans').doc(id).set(payload, { merge: true });
            return { success: true, id };
        } else {
            const ref = await db.collection('subscription_plans').add({ ...payload, createdAt: Timestamp.now() });
            return { success: true, id: ref.id };
        }
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

export async function deleteSubscriptionPlanAction(planId: string) {
    const db = getDb();
    if (!db) return { success: false, error: 'Database offline' };
    try {
        await db.collection('subscription_plans').doc(planId).delete();
        return { success: true };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

export async function getAllUserSubscriptionsAction(opts?: { status?: string; limit?: number }) {
    const db = getDb();
    if (!db) return { success: false, subscriptions: [] };
    try {
        let q: Query = db.collection('ride_subscriptions').orderBy('createdAt', 'desc');
        if (opts?.status) q = q.where('status', '==', opts.status);
        const snap = await q.limit(opts?.limit || 200).get();
        return {
            success: true,
            subscriptions: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
        };
    } catch (e) {
        return { success: false, subscriptions: [], error: (e as Error).message };
    }
}

export async function updateSubscriptionStatusAction(subscriptionId: string, status: 'active' | 'cancelled' | 'expired') {
    const db = getDb();
    if (!db) return { success: false, error: 'Database offline' };
    try {
        await db.collection('ride_subscriptions').doc(subscriptionId).update({ status, updatedAt: Timestamp.now() });
        return { success: true };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}

/* ========================================================
   ⭐ STARS REDEMPTION
======================================================== */
/* ========================================================
   🛡️ RBAC: ROLE & AUDIT LOG MANAGEMENT
======================================================== */

export interface RoleRecord {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  isSystem?: boolean;
  createdBy: string;
  createdAt: string | null;
  updatedAt?: string | null;
}

export async function listRolesAction(): Promise<{ success: boolean; roles: RoleRecord[]; error?: string }> {
  const db = getDb();
  if (!db) return { success: false, roles: [], error: 'Database offline' };
  try {
    const snap = await db.collection('roles').orderBy('createdAt', 'desc').get();
    const roles = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name || '',
        description: data.description || '',
        permissions: data.permissions || [],
        isSystem: data.isSystem || false,
        createdBy: data.createdBy || '',
        createdAt: data.createdAt?._seconds ? new Date(data.createdAt._seconds * 1000).toISOString() : null,
        updatedAt: data.updatedAt?._seconds ? new Date(data.updatedAt._seconds * 1000).toISOString() : null,
      } as RoleRecord;
    });
    return { success: true, roles };
  } catch (e: any) {
    return { success: false, roles: [], error: e.message };
  }
}

export async function createRoleAction(data: {
  name: string;
  description: string;
  permissions: string[];
  createdBy: string;
}): Promise<{ success: boolean; id?: string; error?: string }> {
  const db = getDb();
  if (!db) return { success: false, error: 'Database offline' };
  try {
    const ref = await db.collection('roles').add({
      name: data.name,
      description: data.description,
      permissions: data.permissions,
      isSystem: false,
      createdBy: data.createdBy,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    await writeAuditLog({
      action: 'role_created',
      actorId: data.createdBy,
      targetId: ref.id,
      targetType: 'role',
      details: { name: data.name, permissions: data.permissions },
    });
    return { success: true, id: ref.id };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function updateRoleAction(
  roleId: string,
  data: { name?: string; description?: string; permissions?: string[] },
  updatedBy: string
): Promise<{ success: boolean; error?: string }> {
  const db = getDb();
  if (!db) return { success: false, error: 'Database offline' };
  try {
    const roleRef = db.collection('roles').doc(roleId);
    const roleSnap = await roleRef.get();
    if (!roleSnap.exists) return { success: false, error: 'Role not found' };
    if (roleSnap.data()?.isSystem) return { success: false, error: 'Cannot modify a system role' };

    await roleRef.update({ ...data, updatedAt: Timestamp.now() });
    await writeAuditLog({
      action: 'role_updated',
      actorId: updatedBy,
      targetId: roleId,
      targetType: 'role',
      details: data,
    });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function deleteRoleAction(
  roleId: string,
  deletedBy: string
): Promise<{ success: boolean; error?: string }> {
  const db = getDb();
  if (!db) return { success: false, error: 'Database offline' };
  try {
    const roleRef = db.collection('roles').doc(roleId);
    const roleSnap = await roleRef.get();
    if (!roleSnap.exists) return { success: false, error: 'Role not found' };
    if (roleSnap.data()?.isSystem) return { success: false, error: 'Cannot delete a system role' };

    await roleRef.delete();
    await writeAuditLog({
      action: 'role_deleted',
      actorId: deletedBy,
      targetId: roleId,
      targetType: 'role',
      details: { name: roleSnap.data()?.name },
    });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function assignRoleToAdminAction(
  adminId: string,
  roleId: string | null,
  assignedBy: string
): Promise<{ success: boolean; error?: string }> {
  const db = getDb();
  if (!db) return { success: false, error: 'Database offline' };
  if (adminId === ADMIN_UID) return { success: false, error: 'Cannot modify the super admin.' };
  try {
    await db.collection('admins').doc(adminId).update({
      roleId: roleId || null,
      updatedAt: Timestamp.now(),
    });
    await writeAuditLog({
      action: 'role_assigned',
      actorId: assignedBy,
      targetId: adminId,
      targetType: 'admin',
      details: { roleId },
    });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

/* ========================================================
   📋 AUDIT LOGGING
======================================================== */

interface AuditEntry {
  action: string;
  actorId: string;
  targetId?: string;
  targetType?: string;
  details?: Record<string, any>;
}

async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    const db = getDb();
    if (!db) return;
    await db.collection('audit_logs').add({
      ...entry,
      timestamp: Timestamp.now(),
      environment: process.env.NODE_ENV || 'development',
    });
  } catch {}
}

export async function listAuditLogsAction(opts?: {
  limit?: number;
  actorId?: string;
  action?: string;
}): Promise<{ success: boolean; logs: any[]; error?: string }> {
  const db = getDb();
  if (!db) return { success: false, logs: [], error: 'Database offline' };
  try {
    let q: any = db.collection('audit_logs').orderBy('timestamp', 'desc');
    if (opts?.actorId) q = q.where('actorId', '==', opts.actorId);
    if (opts?.action) q = q.where('action', '==', opts.action);
    const snap = await q.limit(opts?.limit || 100).get();
    const logs = snap.docs.map((d: DocumentSnapshot) => {
      const data = d.data()!;
      return {
        id: d.id,
        ...data,
        timestamp: data.timestamp?._seconds ? new Date(data.timestamp._seconds * 1000).toISOString() : null,
      };
    });
    return { success: true, logs };
  } catch (e: any) {
    return { success: false, logs: [], error: e.message };
  }
}

export async function redeemStarsAction(userId: string, starsToRedeem: number) {
    const db = getDb();
    if (!db) return { success: false, error: 'Database offline' };
    try {
        const configSnap = await db.doc('system/settings/loyalty/config').get();
        const config = configSnap.exists ? configSnap.data()! : { redemptionRate: 100, minRedemption: 100 };
        const redemptionRate: number = config.redemptionRate || 100;
        const minRedemption: number = config.minRedemption || 100;
        if (starsToRedeem < minRedemption) {
            return { success: false, error: `Minimum redemption is ${minRedemption} stars.` };
        }
        const walletRef = db.collection('wallets').doc(userId);
        const walletSnap = await walletRef.get();
        const currentStars: number = walletSnap.data()?.stars || walletSnap.data()?.points || 0;
        if (currentStars < starsToRedeem) {
            return { success: false, error: 'Insufficient stars balance.' };
        }
        const creditAmount = Math.floor(starsToRedeem / redemptionRate);
        if (creditAmount <= 0) {
            return { success: false, error: 'Stars amount too small to redeem.' };
        }
        const batch = db.batch();
        batch.update(walletRef, {
            balance: FieldValue.increment(creditAmount),
            stars: FieldValue.increment(-starsToRedeem),
            points: FieldValue.increment(-starsToRedeem),
        });
        const txRef = db.collection('users').doc(userId).collection('transactions').doc();
        batch.set(txRef, {
            userId,
            amount: creditAmount,
            stars: starsToRedeem,
            type: 'redemption',
            status: 'completed',
            details: `Redeemed ${starsToRedeem} stars for ₣${creditAmount}`,
            serviceType: 'loyalty',
            transactionDate: Timestamp.now(),
        });
        await batch.commit();
        return { success: true, creditAmount };
    } catch (e) {
        return { success: false, error: (e as Error).message };
    }
}
