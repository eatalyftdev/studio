'use server';
/**
 * @fileOverview Administrative actions for vendor management.
 * Handles server-side user creation and profile synchronization.
 */

import { getAuth, getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export async function createVendorAction(data: any) {
  const auth = getAuth();
  const db = getDb();

  if (!auth || !db) return { success: false, error: 'Database or Auth SDK offline' };

  try {
    // 1. Create Auth User in Firebase Auth
    const userRecord = await auth.createUser({
      email: data.email,
      password: data.password,
      displayName: data.name,
      photoURL: data.photoUrl || null,
    });

    const uid = userRecord.uid;
    const batch = db.batch();

    // 2. Initialize Central Identity Node
    const userRef = db.collection('users').doc(uid);
    batch.set(userRef, {
      id: uid,
      uid: uid,
      firstName: data.name.split(' ')[0],
      lastName: data.name.split(' ').slice(1).join(' ') || '',
      email: data.email,
      phoneNumber: data.phoneNumber,
      role: 'vendor',
      active: true,
      createdAt: Timestamp.now(),
    });

    // 3. Initialize Culinary Partner Node with Geospatial Intelligence
    const vendorRef = db.collection('vendors').doc(uid);
    batch.set(vendorRef, {
      id: uid,
      ownerId: uid,
      name: data.name,
      email: data.email,
      phoneNumber: data.phoneNumber,
      address: data.address,
      location: {
          latitude: Number(data.latitude),
          longitude: Number(data.longitude)
      },
      isVerified: true,
      isOpen: true,
      photoUrl: data.photoUrl || null,
      estimatedPrepTime: Number(data.estimatedPrepTime) || 25,
      slogan: data.slogan || '',
      cuisine: data.cuisine || [],
      rating: 5.0,
      createdAt: Timestamp.now(),
      status: 'active',
    });

    // 4. Initialize Financial Settlement Node (Wallet)
    const walletRef = db.collection('wallets').doc(uid);
    batch.set(walletRef, {
      id: uid,
      uid: uid,
      role: "vendor",
      balance: 0,
      points: 0,
      currency: "XAF",
      status: "active",
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });

    await batch.commit();

    return { success: true, data: { uid } };
  } catch (error: any) {
    console.error("Admin: Vendor creation protocol failed:", error.message);
    return { success: false, error: error.message };
  }
}
