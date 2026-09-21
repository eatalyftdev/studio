import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { PARCEL_API_URL, proxyToService } from '@/lib/api-config';
import { verifyToken } from '@/lib/api-auth';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { notifyParcelDelivered } from '@/lib/whatsapp/triggers/parcel';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

  const authHeader = request.headers.get('Authorization');
  const body = await request.json();
  const { parcelId } = body;

  if (!parcelId) {
    return NextResponse.json({ error: 'MISSING_PARCEL_ID', message: 'parcelId is required.' }, { status: 400 });
  }

  // 1. Try Railway parcel microservice
  const upstream = await proxyToService(
    `${PARCEL_API_URL}/services/parcel/complete`,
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

    // Unified notify: inapp record (provider sends above cover whatsapp/fcm).
    import('@/lib/notify/order-workflow').then((m) =>
      m.emitOrderEvent({ collection: 'parcels', docId: parcelId, event: 'order.delivered', channels: ['inapp'] }).catch(() => {}),
    ).catch(() => {});

    /* Notify customer — parcel delivered (non-blocking) */
    if (parcelUserId) {
      // FCM + legacy notification
      fetchUserForNotification(parcelUserId).then(u => {
        if (u) notifyUser(u, ['whatsapp', 'fcm'], NotificationEvent.TRIP_STATUS_UPDATE, {
          status: 'Livré',
          detail: 'Votre colis a été livré avec succès.',
        }).catch(() => {});
      }).catch(() => {});

      // WhatsApp delivered — sender + admin (fire-and-forget)
      if (parcelSnapshot) {
        const snap = parcelSnapshot;
        db.collection('users').doc(parcelUserId).get().then(userSnap => {
          const u = userSnap.data() || {};
          const phone: string = u.phone || u.phoneNumber || '';
          if (!phone) return;
          notifyParcelDelivered({
            id: parcelId,
            trackingId: snap.trackingId,
            sender: {
              name: `${u.firstName || 'Customer'} ${u.lastName || ''}`.trim(),
              phone,
            },
            recipient: { name: snap.receiverName, phone: snap.receiverPhone },
            deliveryAddress: snap.dropoffLocation,
            currency: 'XAF',
          }).catch(() => {});
        }).catch(() => {});
      }
    }

    return NextResponse.json({ success: true, status: "completed" });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
