'use server';
/**
 * Server-side ride flow helpers using Firestore admin SDK.
 *
 * Exports:
 * - assignRideToNearestDriver({ rideId, waitSeconds? }) : transactional assignment
 * - startRide({ rideId, driverId }) : mark ride in_progress (transactional)
 * - completeRide({ rideId, paymentMethod }) : finalize ride, handle payment (wallet or cash)
 *
 * Notes:
 * - All modifications use transactions to avoid races and ensure single-winner assignment.
 * - Payment via wallet debits user balance atomically; cash marks paymentPending and completes ride.
 * - Notifications hooks (sendWhatsApp, sendPush) are placeholders and should be implemented per env.
 *
 * Environment requirements:
 * - process.env.SHIPDAY_API_KEY / ENDPOINT if using fallback
 * - process.env.MESOMB_* keys for webhook verification (see payment-flow.ts)
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { getHaversineDistanceMeters, calculateRideFare } from '@/lib/fare';
import { sendWhatsApp } from '@/api/whatsapp/twilio'; // placeholder - safe if keys empty
import { chargeWallet } from '@/ai/flows/payment-flow';

type Coord = { latitude: number; longitude: number };

async function findNearestAvailableDriver(db: any, pickup: Coord) {
  // Fetch candidates - this is a simple scan; for scale, integrate GeoFire / geohashes and indexes.
  const driversSnap = await db.collection('drivers').where('status', 'in', ['online', 'busy', 'offline']).get();

  let nearest: { id: string; data: any } | null = null;
  let distance = Number.POSITIVE_INFINITY;
  driversSnap.forEach((d: any) => {
    const data = d.data();
    // canonical availability check
    const isAvailable = data && (data.status === 'online' || data.isAvailable === true || data.availability === 'online');
    if (!isAvailable) return;
    if (!data.location || typeof data.location.latitude !== 'number') return;
    const dist = getHaversineDistanceMeters(pickup as any, data.location as any);
    if (dist < distance) {
      distance = dist;
      nearest = { id: d.id, data };
    }
  });
  return nearest;
}

/**
 * Attempt to transactionally assign a ride to nearest available driver.
 * waitSeconds: if >0, the function will short-poll for drivers for that many seconds before giving up.
 */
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

  // Load ride once
  const rideSnap = await rideRef.get();
  if (!rideSnap.exists) return { success: false, message: 'Ride not found' };
  const ride = rideSnap.data();
  if (!ride || ride.status !== 'requested' || !ride.pickupCoords) {
    return { success: false, message: `Ride not in a requestable state. status=${ride?.status}` };
  }

  while (Date.now() - start < timeout) {
    const candidate = await findNearestAvailableDriver(getDb(), ride.pickupCoords);
    if (candidate) {
      try {
        await getDb().runTransaction(async (tx: any) => {
          const rSnap = await tx.get(rideRef);
          if (!rSnap.exists()) throw new Error('Ride disappeared');
          const rData = rSnap.data();
          if (rData.status !== 'requested') throw new Error('Ride no longer available');

          const driverRef = db.collection('drivers').doc(candidate!.id);
          const dSnap = await tx.get(driverRef);
          if (!dSnap.exists()) throw new Error('Driver disappeared');
          const dData = dSnap.data();
          const stillAvailable = dData && (dData.status === 'online' || dData.isAvailable === true || dData.availability === 'online');
          if (!stillAvailable) throw new Error('Driver no longer available');

          // assign
          tx.update(rideRef, {
            status: 'matched',
            driverId: candidate!.id,
            publicToDrivers: false,
            assignedAt: Timestamp.now(),
            assignedBy: 'auto',
          });
          tx.update(driverRef, {
            status: 'busy',
            isAvailable: false,
            availability: 'busy',
            currentJobId: rideId,
            lastAssignedAt: Timestamp.now(),
            lastSeen: Timestamp.now(),
          });
        });

        // Notification (best-effort)
        try {
          if (candidate!.data.phoneNumber) {
            await sendWhatsApp(candidate!.data.phoneNumber, `New ride assigned: ${rideId}`);
          }
        } catch (e) {
          console.error('WhatsApp notify failed', e);
        }

        return { success: true, message: `Assigned to driver ${candidate!.id}` };
      } catch (err: any) {
        console.error('Assignment transaction failed:', err?.message || err);
        // Race, retry
      }
    }
    // wait & retry
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }

  // if timeout -> caller handles fallback (Shipday or manual dispatch)
  return { success: false, message: 'No drivers available within timeout' };
}

/**
 * Start ride: driver marks the ride as in_progress. Transaction ensures driver owns the ride.
 */
export async function startRide({ rideId, driverId }: { rideId: string; driverId: string }) {
  const db = getDb();
  const rideRef = db.collection('rides').doc(rideId);
  const driverRef = db.collection('drivers').doc(driverId);

  await db.runTransaction(async (tx: any) => {
    const rideSnap = await tx.get(rideRef);
    if (!rideSnap.exists()) throw new Error('Ride not found');
    const ride = rideSnap.data();
    if (ride.driverId !== driverId) throw new Error('Driver does not own this ride');
    if (ride.status !== 'matched') throw new Error('Ride not in matched state');

    tx.update(rideRef, {
      status: 'in_progress',
      startedAt: Timestamp.now(),
    });

    tx.update(driverRef, {
      status: 'busy',
      isAvailable: false,
      availability: 'busy',
      lastSeen: Timestamp.now(),
    });
  });

  return { success: true };
}

/**
 * Complete ride: finalize trip and handle payment.
 * paymentMethod: 'wallet' | 'cash'
 * If wallet: debit user wallet via transaction; if insufficient -> fail.
 * If cash: mark paymentPending -> driver collects cash and later mark collected via admin/driver flow.
 */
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
    if (!rideSnap.exists()) throw new Error('Ride not found');
    const ride = rideSnap.data();
    if (!ride) throw new Error('Ride data missing');
    if (ride.status !== 'in_progress') throw new Error('Ride is not in progress');

    const userRef = db.collection('users').doc(ride.userId);
    const driverRef = db.collection('drivers').doc(ride.driverId || '');
    const driverSnap = await tx.get(driverRef);
    const userSnap = await tx.get(userRef);

    // compute fare
    const fare = calculateRideFare({
      distanceMeters: actualDistanceMeters,
      durationMinutes: actualDurationMinutes,
      options: {},
    });

    // finalize ride doc
    const updates: any = {
      status: 'completed',
      completedAt: Timestamp.now(),
      fare,
      actualDistanceMeters,
      actualDurationMinutes,
      paymentMethod,
    };

    if (paymentMethod === 'wallet') {
      // debit user wallet
      const userData = userSnap.exists() ? userSnap.data() : null;
      const balance = (userData && userData.wallet && typeof userData.wallet.balance === 'number') ? userData.wallet.balance : 0;
      if (balance < fare) {
        throw new Error('Insufficient wallet balance');
      }
      // update user wallet
      tx.update(userRef, { 'wallet.balance': balance - fare });
      // record transaction
      const txRef = db.collection('transactions').doc();
      tx.set(txRef, {
        id: txRef.id,
        userId: ride.userId,
        driverId: ride.driverId || '',
        rideId,
        amount: fare,
        method: 'wallet',
        createdAt: Timestamp.now(),
      });
      updates.paymentStatus = 'paid';
      updates.paidAt = Timestamp.now();
    } else {
      // cash
      updates.paymentStatus = 'pending';
    }

    tx.update(rideRef, updates);

    // update driver status and earnings
    if (driverSnap.exists()) {
      const d = driverSnap.data();
      const prevEarnings = d.totalEarnings || 0;
      tx.update(driverRef, {
        status: 'online', // set driver back to online (if desired); client will manage availability
        isAvailable: true,
        availability: 'online',
        lastSeen: Timestamp.now(),
        totalEarnings: prevEarnings + fare,
        currentJobId: '',
      });
    }

    // notifications (best-effort outside transaction)
    setTimeout(async () => {
      try {
        if (userSnap.exists()) {
          const userData = userSnap.data();
          if (userData?.phoneNumber) {
            await sendWhatsApp(userData.phoneNumber, `Your ride ${rideId} is completed. Fare: ${fare / 100}`);
          }
        }
      } catch (e) {
        console.error('Notify user failed', e);
      }
    }, 0);

    return { success: true, fare };
  });
}

/* Flow wrapper exported for ai/genkit usage (if used elsewhere) */
const RideFlowInputSchema = z.object({
  rideId: z.string(),
});
export async function assignRideFlow(input: { rideId: string }) {
  return assignRideToNearestDriver({ rideId: input.rideId, waitSeconds: 8 });
}

export default {
  assignRideToNearestDriver,
  startRide,
  completeRide,
};
