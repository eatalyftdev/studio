'use server';
/**
 * @fileOverview Administrative actions for agency management.
 * Handles server-side user creation and agency profile initialization.
 */

import { getAuth, getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export async function createAgencyAction(data: any) {
  // Obtain privileged SDK services
  const auth = getAuth();
  const db = getDb();

  try {
    // 1. Create Auth User in Firebase Auth
    // This allows admins to onboard agencies without interfering with their own session.
    const userRecord = await auth.createUser({
      email: data.email,
      password: data.password,
      displayName: data.managerName,
      photoURL: data.logoUrl || null,
    });

    const uid = userRecord.uid;
    const batch = db.batch();

    // 2. Initialize Central Identity Node
    const userRef = db.collection('users').doc(uid);
    const [firstName = 'Agency', ...lastNameParts] = data.managerName.split(' ');
    const lastName = lastNameParts.join(' ') || 'Manager';

    batch.set(userRef, {
      id: uid,
      uid: uid,
      firstName,
      lastName,
      email: data.email,
      phoneNumber: data.phoneNumber,
      role: 'agency_manager',
      active: true,
      managedAgencyId: uid,
      photoURL: data.logoUrl || null,
      createdAt: Timestamp.now(),
    });

    // 3. Initialize Agency Hub Node
    const agencyRef = db.collection('agencies').doc(uid);
    batch.set(agencyRef, {
      id: uid,
      name: data.agencyName,
      managerId: uid,
      email: data.email,
      phoneNumber: data.phoneNumber,
      headOffice: data.headOffice,
      logoUrl: data.logoUrl || null,
      country: data.country,
      operatingCities: data.operatingCities || [],
      fleet: data.fleet || { bus75: 0, bus65: 0, bus50: 0, bus30: 0, bus18: 0 },
      isVerified: true, // Admin created agencies are pre-verified
      status: 'active',
      createdAt: Timestamp.now(),
    });

    // 4. Initialize Financial Settlement Node (Wallet)
    const walletRef = db.collection('wallets').doc(uid);
    batch.set(walletRef, {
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

    // Commit all initialization nodes atomically
    await batch.commit();

    return { success: true, uid };
  } catch (error: any) {
    console.error("Admin Protocol Error: Agency creation sequence failed:", error.message);
    return { success: false, error: error.message };
  }
}
