import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { fetchDriverRequestsInTx, syncDriverRequestsWrite } from '@/lib/sync-driver-request';
import { verifyToken } from '@/lib/api-auth';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { runInBackground } from '@/lib/background';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * Cancel a ride and release the driver back to available status.
 * Updates ALL driver_requests for this ride (regardless of current status) to 'cancelled'.
 * Can be called by the passenger, driver, or admin.
 */
export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const callerId = authResult.decoded.uid;
  const decoded = authResult.decoded;

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'Service temporarily unavailable.' }, { status: 503 });

  try {
    const { rideId } = await request.json();
    if (!rideId) return NextResponse.json({ error: 'rideId required' }, { status: 400 });

    await db.runTransaction(async (tx) => {
      const rideRef = db.collection('rides').doc(rideId);

      // ── All reads first ───────────────────────────────────────────────
      const [rideSnap, driverRequestsSnap] = await Promise.all([
        tx.get(rideRef),
        fetchDriverRequestsInTx(db, tx, rideId),
      ]);

      if (!rideSnap.exists) throw new Error('Ride not found');
      const ride = rideSnap.data()!;

      const isAdmin = decoded.admin === true;
      const isCaller = ride.userId === callerId || ride.driverId === callerId;
      if (!isCaller && !isAdmin) throw new Error('Not authorized to cancel this ride');
      if (ride.status === 'completed') throw new Error('Ride already completed');

      // ── All writes ────────────────────────────────────────────────────
      tx.update(rideRef, {
        status: 'cancelled',
        cancelledAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        cancelledBy: callerId,
      });

      if (ride.driverId) {
        tx.update(db.collection('drivers').doc(ride.driverId), {
          availability: 'available',
          currentJobId: null,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      syncDriverRequestsWrite(tx, driverRequestsSnap, 'cancelled', ride.driverId);
    });

    /* Notify user that their ride was cancelled — after the response. */
    runInBackground(async () => {
      const u = await fetchUserForNotification(callerId);
      if (u) await notifyUser(u, ['whatsapp', 'fcm'], NotificationEvent.RIDE_CANCELLED, {
        tripId: rideId,
        reason: 'Annulation demandée',
      });
      // Unified notify: inapp record for customer + driver (provider sends above).
      const m = await import('@/lib/notify/order-workflow');
      await m.emitOrderEvent({ collection: 'rides', docId: rideId, event: 'ride.cancelled', channels: ['inapp'] });
    }, 'rides/cancel:notify');

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
