import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { RIDE_API_URL, proxyToService } from '@/lib/api-config';
import { logger } from '@/lib/server-logger';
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
  const authHeader = request.headers.get('Authorization');

  // 1. Try Railway rides microservice
  const upstream = await proxyToService(
    `${RIDE_API_URL}/api/rides/accept`,
    'POST',
    authHeader,
    body
  );

  if (upstream) {
    if (upstream.ok) {
      const data = await upstream.json();
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  // 2. Fallback: internal Firebase Admin SDK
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

    // Fire ride confirmation email (non-blocking)
    if (result._email?.to) {
      triggerRideBooked({
        recipientEmail: result._email.to,
        status: 'confirmed',
        userName: result._email.userName,
        bookingId: rideId,
        pickupLocation: result._email.pickupLocation,
        dropoffLocation: result._email.dropoffLocation,
        dateTime: result._email.dateTime,
        driverName: result._email.driverName,
        vehicleDetails: result._email.vehicleDetails,
        eta: result._email.eta,
        totalAmount: result._email.totalAmount,
        paymentMethod: result._email.paymentMethod,
        trackingUrl: `${process.env.NEXT_PUBLIC_APP_URL || ''}/ride/${rideId}`,
      }).catch(err => logger.warn('[Rides/Accept] Email trigger failed', { extra: { error: err.message } }));
    }

    /* Notify passenger via WhatsApp + FCM (non-blocking) */
    if (result._email) {
      const notifyUserId = (result as any)._userId;
      if (notifyUserId) {
        fetchUserForNotification(notifyUserId).then(u => {
          if (u) notifyUser(u, ['whatsapp', 'fcm'], NotificationEvent.RIDE_ACCEPTED, {
            driverName: result._email!.driverName,
            plate:      result._email!.vehicleDetails,
            eta:        result._email!.eta ?? '10–15 min',
          }).catch(() => {});
        }).catch(() => {});
      }

      // WhatsApp ride-confirmed + driver-details (fire-and-forget)
      if (result._email.passengerPhone) {
        const waRide = {
          bookingId: rideId,
          passenger: { name: result._email.userName, phone: result._email.passengerPhone },
          driver: {
            name: result._email.driverName,
            phone: result._email.driverPhone ?? '',
            rating: result._email.driverRating ?? 5,
            vehicle: {
              make: result._email.vehicleMake ?? 'Vehicle',
              color: result._email.vehicleColor ?? 'N/A',
              plate: result._email.licensePlate ?? '',
            },
          },
          pickup: result._email.pickupLocation,
          destination: result._email.dropoffLocation,
          currency: 'XAF',
          estimatedFare: result._email.totalAmount,
          eta: typeof result._email.eta === 'number' ? result._email.eta : 12,
        };
        notifyRideConfirmed(waRide).catch(() => {});
        notifyDriverDetails(waRide).catch(() => {});
      }
    }

    return NextResponse.json({ success: result.success, chatId: result.chatId });

  } catch (error) {
    logger.error('[Rides/Accept] Operation failed', { route: '/api/rides/accept', extra: { error: (error as Error).message } });
    return NextResponse.json({ error: 'HANDSHAKE_FAILED', message: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
