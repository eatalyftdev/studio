import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyToken } from '@/lib/api-auth';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { runInBackground } from '@/lib/background';
import { notifyParcelDelivered } from '@/lib/whatsapp/triggers/parcel';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

  const body = await request.json();
  const { parcelId } = body;

  if (!parcelId) {
    return NextResponse.json({ error: 'MISSING_PARCEL_ID', message: 'parcelId is required.' }, { status: 400 });
  }

  // Monolith: parcel completion executes in-app (no external microservice).
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'Service temporarily unavailable.' }, { status: 503 });

  try {
    let parcelUserId: string | undefined;
    let parcelSnapshot: { trackingId: string; dropoffLocation: string; receiverName: string; receiverPhone: string; price: number } | undefined;

    await db.runTransaction(async (tx) => {
      const parcelRef = db.collection('parcels').doc(parcelId);
      const pSnap = await tx.get(parcelRef);
      if (!pSnap.exists) throw new Error("Parcel manifest not found.");
      const data = pSnap.data()!;
      parcelUserId = data.userId;
      parcelSnapshot = {
        trackingId: data.trackingId || parcelId,
        dropoffLocation: data.dropoffLocation || data.deliveryAddress || '',
        receiverName: data.receiverName || data.recipientName || 'Recipient',
        receiverPhone: data.receiverPhone || data.recipientPhone || '',
        price: Number(data.price || 0),
      };

      tx.update(parcelRef, {
        status: 'delivered',
        completedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });

      if (data.agentId) {
        const agentRef = db.collection('agents').doc(data.agentId);
        tx.update(agentRef, { availability: 'available', currentJobId: null, updatedAt: FieldValue.serverTimestamp() });
      }
    });

    runInBackground(async () => {
      // Unified notify: inapp record (provider sends below cover whatsapp/fcm).
      const m = await import('@/lib/notify/order-workflow');
      await m.emitOrderEvent({ collection: 'parcels', docId: parcelId, event: 'order.delivered', channels: ['inapp'] });

      /* Notify customer — parcel delivered */
      if (!parcelUserId) return;

      // FCM + legacy notification
      const u = await fetchUserForNotification(parcelUserId);
      if (u) await notifyUser(u, ['whatsapp', 'fcm'], NotificationEvent.TRIP_STATUS_UPDATE, {
        status: 'Livré',
        detail: 'Votre colis a été livré avec succès.',
      });

      // WhatsApp delivered — sender + admin
      if (parcelSnapshot) {
        const snap = parcelSnapshot;
        const userSnap = await db.collection('users').doc(parcelUserId).get();
        const profile = userSnap.data() || {};
        const phone: string = profile.phone || profile.phoneNumber || '';
        if (!phone) return;
        await notifyParcelDelivered({
          id: parcelId,
          trackingId: snap.trackingId,
          sender: {
            name: `${profile.firstName || 'Customer'} ${profile.lastName || ''}`.trim(),
            phone,
          },
          recipient: { name: snap.receiverName, phone: snap.receiverPhone },
          deliveryAddress: snap.dropoffLocation,
          currency: 'XAF',
        });
      }
    }, 'parcel/complete:notify');

    return NextResponse.json({ success: true, status: "completed" });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
