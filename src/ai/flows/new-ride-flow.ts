'use server';
/**
 * @fileOverview EataLyft Enterprise Ride-Matching Authority.
 * Handles the complete ride lifecycle using the Firebase Admin SDK.
 * 
 * - requestRide: Initializes mission and finds best driver.
 * - acceptRide: Transactional driver assignment.
 * - startRide: Transitions to in-progress state.
 * - completeRide: Fare calculation and financial settlement.
 */

import { getDb } from '@/ai/firebase';
import { Timestamp, FieldValue, Firestore, Transaction, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { calculateRideFare } from '@/lib/fare';
import { sendNotification } from './send-notification-flow';

type Coord = { latitude: number; longitude: number };

/**
 * Finds and ranks the best available drivers within a radius.
 */
async function findOptimalDriver(db: Firestore, pickup: Coord) {
  // Query for online and available drivers
  const driversSnap = await db.collection('drivers')
    .where('isOnline', '==', true)
    .where('availability', '==', 'available')
    .limit(10)
    .get();

  if (driversSnap.empty) return null;

  const candidates = driversSnap.docs.map((doc: QueryDocumentSnapshot) => {
    const data = doc.data();
    const driverLoc = data.location || { latitude: 0, longitude: 0 };
    // Basic Pythagorean distance for ranking (in a real app, use H3 or Geofire)
    const distance = Math.sqrt(
      Math.pow(pickup.latitude - driverLoc.latitude, 2) + 
      Math.pow(pickup.longitude - driverLoc.longitude, 2)
    );
    return { id: doc.id, data, distance };
  });

  // Rank by Distance (Asc) and Rating (Desc)
  return candidates.sort((a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    return (b.data.rating || 0) - (a.data.rating || 0);
  })[0];
}

/**
 * Rider Protocol: Initialize mission and find pilot.
 */
export async function requestRideAction(payload: {
  userId: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupCoords: Coord;
  dropoffCoords: Coord;
  serviceClass: string;
  paymentMethod: 'wallet' | 'cash';
}) {
  const db = getDb();
  
  try {
    const candidate = await findOptimalDriver(db, payload.pickupCoords);
    
    const rideRef = db.collection('rides').doc();
    const rideData = {
      ...payload,
      id: rideRef.id,
      status: 'searching',
      driverId: null,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    await rideRef.set(rideData);

    if (candidate) {
      // Create a specific request node for the driver
      const requestRef = db.collection('driver_requests').doc();
      await requestRef.set({
        id: requestRef.id,
        rideId: rideRef.id,
        driverId: candidate.id,
        status: 'pending',
        expiresAt: Timestamp.fromMillis(Date.now() + 30000), // 30s expiry
        createdAt: Timestamp.now(),
      });

      // Dispatch Push Notification to Pilot
      if (candidate.data.fcmToken) {
        await sendNotification({
          fcmToken: candidate.data.fcmToken,
          title: "New Mission Alert! 🚕",
          body: `Ride requested to ${payload.dropoffAddress.split(',')[0]}. Tap to accept.`,
          sound: 'default',
          data: { type: 'new_ride_request', rideId: rideRef.id }
        }).catch(console.error);
      }
    }

    return { success: true, rideId: rideRef.id };
  } catch (error) {
    console.error("Ride Request Protocol Failure:", (error as Error).message);
    return { success: false, error: (error as Error).message };
  }
}

/**
 * Driver Protocol: Transactional Assignment.
 */
export async function acceptRideAction(rideId: string, driverId: string) {
  const db = getDb();
  const rideRef = db.collection('rides').doc(rideId);
  const driverRef = db.collection('drivers').doc(driverId);

  try {
    return await db.runTransaction(async (tx: Transaction) => {
      const rideSnap = await tx.get(rideRef);
      const driverSnap = await tx.get(driverRef);

      if (!rideSnap.exists) throw new Error("Mission node expired.");
      const ride = rideSnap.data()!;
      if (ride.status !== 'searching' || ride.driverId) throw new Error("Mission already claimed.");

      const driver = driverSnap.data()!;
      if (driver.availability !== 'available') throw new Error("Pilot node busy.");

      // Atomic Update: Link nodes
      tx.update(rideRef, {
        status: 'matched',
        driverId: driverId,
        assignedAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      });

      tx.update(driverRef, {
        availability: 'busy',
        currentJobId: rideId,
        updatedAt: Timestamp.now()
      });

      return { success: true };
    });
  } catch (error) {
    console.error("Assignment Protocol Failure:", (error as Error).message);
    return { success: false, error: (error as Error).message };
  }
}

/**
 * Driver Protocol: Start Mission.
 */
export async function startRideAction(rideId: string, driverId: string) {
  const db = getDb();
  const rideRef = db.collection('rides').doc(rideId);

  try {
    await rideRef.update({
      status: 'in_progress',
      startedAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });
    return { success: true };
  } catch (error) {
    return { success: false, error: (error as Error).message };
  }
}

/**
 * Driver Protocol: Finalize Settlement & Wallet Sync.
 */
export async function completeRideAction(payload: {
  rideId: string;
  distanceMeters: number;
  durationMinutes: number;
}) {
  const db = getDb();
  const rideRef = db.collection('rides').doc(payload.rideId);

  try {
    return await db.runTransaction(async (tx: Transaction) => {
      const rideSnap = await tx.get(rideRef);
      if (!rideSnap.exists) throw new Error("Mission not found.");
      const ride = rideSnap.data()!;

      const userRef = db.collection('users').doc(ride.userId);
      const walletRef = db.collection('wallets').doc(ride.userId);
      const driverRef = db.collection('drivers').doc(ride.driverId);
      const driverWalletRef = db.collection('wallets').doc(ride.driverId);

      // 1. Precise Fare Intelligence
      const fare = calculateRideFare({
        distanceMeters: payload.distanceMeters,
        durationMinutes: payload.durationMinutes,
      });

      const commission = Math.round(fare * 0.2); // 20% Platform Fee
      const driverEarnings = fare - commission;

      // 2. Financial Settlement (If Wallet)
      if (ride.paymentMethod === 'wallet') {
        const walletSnap = await tx.get(walletRef);
        const balance = walletSnap.data()?.balance || 0;
        if (balance < fare) throw new Error("Insufficient user liquidity.");

        tx.update(walletRef, { 
          balance: FieldValue.increment(-fare),
          updatedAt: Timestamp.now() 
        });
        tx.update(userRef, { 'wallet.balance': FieldValue.increment(-fare) });
      }

      // 3. Update Pilot Wallet & Analytics
      tx.update(driverWalletRef, { 
        balance: FieldValue.increment(driverEarnings),
        updatedAt: Timestamp.now()
      });
      
      tx.update(driverRef, {
        availability: 'available',
        currentJobId: null,
        totalTrips: FieldValue.increment(1),
        updatedAt: Timestamp.now()
      });

      // 4. Record Ledger Entries
      const transactionRef = db.collection('transactions').doc();
      tx.set(transactionRef, {
        id: transactionRef.id,
        userId: ride.userId,
        amount: fare,
        type: 'debit',
        status: 'completed',
        details: `Ride Fulfillment: ${payload.rideId.substring(0,6)}`,
        transactionDate: Timestamp.now()
      });

      // 5. Terminal Update
      tx.update(rideRef, {
        status: 'completed',
        fare: fare,
        commission: commission,
        driverEarnings: driverEarnings,
        completedAt: Timestamp.now(),
        updatedAt: Timestamp.now()
      });

      return { success: true, fare };
    });
  } catch (error) {
    console.error("Settlement Protocol Failure:", (error as Error).message);
    return { success: false, error: (error as Error).message };
  }
}
