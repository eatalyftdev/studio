
'use server';
/**
 * Server-side ride flow helpers using Firestore admin SDK.
 *
 * Exports:
 * - assignRideToNearestDriver({ rideId, waitSeconds? }) : transactional assignment
 * - startRide({ rideId, driverId }) : mark ride in_progress (transactional)
 * - completeRide({ rideId, paymentMethod }) : finalize ride, handle payment (wallet or cash)
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { getDb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { calculateRideFare } from '@/lib/fare';
import { sendNotification } from './send-notification-flow';

type Coord = { latitude: number; longitude: number };

async function findNearestAvailableDriver(db: any, pickup: Coord) {
  const driversSnap = await db.collection('drivers').where('status', 'in', ['online']).get();

  let nearest: { id: string; data: any } | null = null;
  let distance = Number.POSITIVE_INFINITY;
  driversSnap.forEach((d: any) => {
    const data = d.data();
    const isAvailable = data && (data.status === 'online' || data.isAvailable === true || data.availability === 'available');
    if (!isAvailable) return;
    if (!data.location || typeof data.location.latitude !== 'number') return;
    
    const dist = Math.abs(pickup.latitude - data.location.latitude) + Math.abs(pickup.longitude - data.location.longitude);
    if (dist < distance) {
      distance = dist;
      nearest = { id: d.id, data };
    }
  });
  return nearest;
}

export async function assignRideToNearestDriver({
  rideId,
  waitSeconds = 8,
}: {
  rideId: string;
  waitSeconds?: number;
}): Promise<{ success: boolean; message: string }> {
  const db = getDb();
  const rideRef = db.collection('rides').doc(rideId);
  const start = Date.now();
  const timeout = (waitSeconds || 0) * 1000;
  const POLL_INTERVAL_MS = 1200;

  const rideSnap = await rideRef.get();
  if (!rideSnap.exists) return { success: false, message: 'Ride not found' };
  const ride = rideSnap.data();
  if (!ride || ride.status !== 'searching' || !ride.pickupCoords) {
    return { success: false, message: `Ride not in a searchable state. status=${ride?.status}` };
  }

  while (Date.now() - start < timeout) {
    const candidate = await findNearestAvailableDriver(db, ride.pickupCoords);
    if (candidate) {
      try {
        await db.runTransaction(async (tx: any) => {
          const rSnap = await tx.get(rideRef);
          const rData = rSnap.data();
          if (rData.status !== 'searching' || rData.driverId) throw new Error('Ride taken');

          const driverRef = db.collection('drivers').doc(candidate!.id);
          const dSnap = await tx.get(driverRef);
          const dData = dSnap.data();
          if (dData.availability !== 'available') throw new Error('Driver busy');

          tx.update(rideRef, {
            status: 'matched',
            driverId: candidate!.id,
            publicToDrivers: false,
            assignedAt: Timestamp.now(),
          });
          tx.update(driverRef, {
            status: 'busy',
            availability: 'busy',
            currentJobId: rideId,
            lastSeen: Timestamp.now(),
          });
        });

        // NOTIFY USER: Pilot Assigned
        const userSnap = await db.collection('users').doc(ride.userId).get();
        const userData = userSnap.data();
        if (userData?.fcmToken) {
            sendNotification({
                fcmToken: userData.fcmToken,
                title: 'Driver Assigned!',
                body: `${candidate!.data.firstName} is on the way in a ${candidate!.data.vehicleDetails?.model || 'car'}.`,
                data: { type: 'ride_accepted', rideId }
            }).catch(console.error);
        }

        return { success: true, message: `Assigned to driver ${candidate!.id}` };
      } catch (err: any) {
        console.error("Assignment attempt failed, retrying...");
      }
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }

  return { success: false, message: 'No drivers available within timeout' };
}

export async function startRide({ rideId, driverId }: { rideId: string; driverId: string }) {
  const db = getDb();
  const rideRef = db.collection('rides').doc(rideId);
  const driverRef = db.collection('drivers').doc(driverId);

  await db.runTransaction(async (tx: any) => {
    const rideSnap = await tx.get(rideRef);
    const ride = rideSnap.data();
    if (ride.driverId !== driverId) throw new Error('Ownership error');

    tx.update(rideRef, {
      status: 'in_progress',
      startedAt: Timestamp.now(),
    });

    tx.update(driverRef, {
      lastSeen: Timestamp.now(),
    });
  });

  return { success: true };
}

export async function completeRide({
  rideId,
  paymentMethod,
  actualDistanceMeters,
  actualDurationMinutes,
}: {
  rideId: string;
  paymentMethod: 'wallet' | 'cash';
  actualDistanceMeters: number;
  actualDurationMinutes: number;
}) {
  const db = getDb();
  const rideRef = db.collection('rides').doc(rideId);

  return db.runTransaction(async (tx: any) => {
    const rideSnap = await tx.get(rideRef);
    const ride = rideSnap.data();
    if (ride.status !== 'in_progress') throw new Error('Not in progress');

    const userRef = db.collection('users').doc(ride.userId);
    const walletRef = db.collection('wallets').doc(ride.userId);
    const driverRef = db.collection('drivers').doc(ride.driverId);

    const fare = calculateRideFare({
      distanceMeters: actualDistanceMeters,
      durationMinutes: actualDurationMinutes,
    });

    const starPoints = Math.floor(fare);

    const updates: any = {
      status: 'completed',
      completedAt: Timestamp.now(),
      fare,
      loyaltyEarned: starPoints,
      paymentMethod,
    };

    if (paymentMethod === 'wallet') {
      const walletSnap = await tx.get(walletRef);
      const balance = walletSnap.exists ? walletSnap.data().balance : 0;
      if (balance < fare) throw new Error('Insufficient balance');

      tx.update(walletRef, { 
        balance: FieldValue.increment(-fare),
        points: FieldValue.increment(starPoints),
        updatedAt: Timestamp.now() 
      });
      
      tx.update(userRef, {
        'wallet.balance': FieldValue.increment(-fare),
        'wallet.points': FieldValue.increment(starPoints)
      });

      const txRef = db.collection('transactions').doc();
      tx.set(txRef, {
        id: txRef.id,
        userId: ride.userId,
        amount: fare,
        type: 'debit',
        status: 'completed',
        details: `Ride Payment (#${rideId.substring(0,6)})`,
        transactionDate: Timestamp.now(),
        loyaltyEarned: starPoints
      });
      updates.paymentStatus = 'paid';
    } else {
      tx.update(walletRef, { points: FieldValue.increment(starPoints) });
      tx.update(userRef, { 'wallet.points': FieldValue.increment(starPoints) });
      updates.paymentStatus = 'pending';
    }

    tx.update(rideRef, updates);

    tx.update(driverRef, {
      status: 'online',
      availability: 'available',
      currentJobId: null,
      lastSeen: Timestamp.now(),
      totalTrips: FieldValue.increment(1)
    });

    // NOTIFY USER: Ride Complete
    const userSnap = await tx.get(userRef);
    const userData = userSnap.data();
    if (userData?.fcmToken) {
        sendNotification({
            fcmToken: userData.fcmToken,
            title: 'Ride Completed!',
            body: `You've arrived! Settlement: ₣${fare.toLocaleString()} • Earned ${starPoints} Stars.`,
            data: { type: 'ride_complete', rideId }
        }).catch(console.error);
    }

    return { success: true, fare, starPoints };
  });
}
