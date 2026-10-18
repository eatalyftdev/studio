import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { logger } from '@/lib/server-logger';
import { runInBackground } from '@/lib/background';
import { verifyToken } from '@/lib/api-auth';
import { triggerRideBooked } from '@/lib/mail/triggers';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { notifyRideConfirmed, notifyDriverDetails } from '@/lib/whatsapp/triggers/ride';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const driverId = authResult.decoded.uid;

  const body = await request.json();

  // Monolith: ride acceptance executes in-app (no external microservice).
  const db = getDb();
  if (!db) {
    return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'Service temporarily unavailable.' }, { status: 503 });
  }

  try {
    const { rideId } = body;

    if (!rideId) {
      return NextResponse.json({ error: 'MISSING_RIDE_ID', message: 'Mission identifier required.' }, { status: 400 });
    }

    const result = await db.runTransaction(async (tx) => {
      const rideRef = db.collection('rides').doc(rideId);
      const driverRef = db.collection('drivers').doc(driverId);

      const rideSnap = await tx.get(rideRef);
      const driverSnap = await tx.get(driverRef);

      if (!rideSnap.exists) throw new Error("Mission manifest not found in current grid.");
      const ride = rideSnap.data()!;

      if (ride.status !== 'searching' || ride.driverId) throw new Error("Mission already claimed by another pilot.");

      const driver = driverSnap.data();
      if (!driver || driver.availability !== 'available') throw new Error("Pilot node is currently busy or offline.");

      const userRef = db.collection('users').doc(ride.userId);
      const userSnap = await tx.get(userRef);
      const userData = userSnap.data() || {};

      const chatRef = db.collection('chats').doc();
      tx.set(chatRef, {
        id: chatRef.id,
        participants: [ride.userId, driverId],
        participantsData: {
          [ride.userId]: { name: `${userData.firstName || 'Rider'} ${userData.lastName || ''}`.trim(), role: 'user', avatarUrl: userData.photoURL || '' },
          [driverId]: { name: `${driver.firstName || 'Pilot'} ${driver.lastName || ''}`.trim(), role: 'driver', avatarUrl: driver.photoUrl || '' }
        },
        rideId,
        category: 'mobility',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        lastMessage: null
      });

      tx.update(rideRef, { status: 'matched', driverId, chatId: chatRef.id, assignedAt: Timestamp.now(), updatedAt: Timestamp.now() });
      tx.update(driverRef, { availability: 'busy', currentJobId: rideId, updatedAt: Timestamp.now() });

      const requestsSnap = await db.collection('driver_requests').where('rideId', '==', rideId).get();
      requestsSnap.forEach(doc => {
        tx.update(doc.ref, { status: doc.data().driverId === driverId ? 'accepted' : 'expired', updatedAt: Timestamp.now() });
      });

      return {
        success: true,
        chatId: chatRef.id,
        _userId: ride.userId,
        _email: {
          to: userData.email,
          userName: `${userData.firstName || 'Rider'} ${userData.lastName || ''}`.trim(),
          driverName: `${driver.firstName || 'Driver'} ${driver.lastName || ''}`.trim(),
          vehicleDetails: [driver.vehicleMake, driver.vehicleModel, driver.licensePlate].filter(Boolean).join(' · ') || 'Vehicle assigned',
          pickupLocation: ride.pickupLocation || ride.pickup?.address || 'Pickup point',
          dropoffLocation: ride.dropoffLocation || ride.dropoff?.address || 'Destination',
          dateTime: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
          eta: ride.eta || ride.estimatedArrival || undefined,
          totalAmount: Number(ride.fare ?? ride.estimatedFare ?? 0),
          paymentMethod: ride.paymentMethod === 'wallet' ? 'EataPay (Wallet)' : (ride.paymentMethod || 'Mobile Money'),
          passengerPhone: userData.phone || userData.phoneNumber || '',
          driverPhone: driver.phone || driver.phoneNumber || '',
          driverRating: Number(driver.rating ?? 5),
          vehicleMake: driver.vehicleMake || driver.vehicleModel || 'Vehicle',
          vehicleColor: driver.vehicleColor || driver.color || 'N/A',
          licensePlate: driver.licensePlate || driver.plateNumber || '',
        },
      };
    });

    // All post-response work (email, WhatsApp, push) runs AFTER the response
    // via the platform-scheduled `after()` hook.
    runInBackground(async () => {
      const email = result._email;
      if (!email) return;

      if (email.to) {
        const emailResult = await triggerRideBooked({
          recipientEmail: email.to,
          status: 'confirmed',
          userName: email.userName,
          bookingId: rideId,
          pickupLocation: email.pickupLocation,
          dropoffLocation: email.dropoffLocation,
          dateTime: email.dateTime,
          driverName: email.driverName,
          vehicleDetails: email.vehicleDetails,
          eta: email.eta,
          totalAmount: email.totalAmount,
          paymentMethod: email.paymentMethod,
          trackingUrl: `${process.env.NEXT_PUBLIC_APP_URL || ''}/ride/${rideId}`,
        });
        if (!emailResult.success) {
          logger.warn('[Rides/Accept] Email trigger failed', { extra: { error: emailResult.error } });
        }
      }

      const notifyUserId = (result as any)._userId;
      if (notifyUserId) {
        const u = await fetchUserForNotification(notifyUserId);
        if (u) {
          await notifyUser(u, ['whatsapp', 'fcm'], NotificationEvent.RIDE_ACCEPTED, {
            driverName: email.driverName,
            plate:      email.vehicleDetails,
            eta:        email.eta ?? '10–15 min',
          });
        }
      }

      // WhatsApp ride-confirmed + driver-details
      if (email.passengerPhone) {
        const waRide = {
          bookingId: rideId,
          passenger: { name: email.userName, phone: email.passengerPhone },
          driver: {
            name: email.driverName,
            phone: email.driverPhone ?? '',
            rating: email.driverRating ?? 5,
            vehicle: {
              make: email.vehicleMake ?? 'Vehicle',
              color: email.vehicleColor ?? 'N/A',
              plate: email.licensePlate ?? '',
            },
          },
          pickup: email.pickupLocation,
          destination: email.dropoffLocation,
          currency: 'XAF',
          estimatedFare: email.totalAmount,
          eta: typeof email.eta === 'number' ? email.eta : 12,
        };
        await Promise.allSettled([notifyRideConfirmed(waRide), notifyDriverDetails(waRide)]);
      }
    }, 'rides/accept:confirmations');

    return NextResponse.json({ success: result.success, chatId: result.chatId });

  } catch (error) {
    logger.error('[Rides/Accept] Operation failed', { route: '/api/rides/accept', extra: { error: (error as Error).message } });
    return NextResponse.json({ error: 'HANDSHAKE_FAILED', message: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
