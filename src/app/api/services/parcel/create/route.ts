import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { verifyToken } from '@/lib/api-auth';
import { haversineDistance } from '@/lib/utils';
import { PARCEL_API_URL, proxyToService } from '@/lib/api-config';
import { logger } from '@/lib/server-logger';
import { generatePublicId } from '@/lib/public-id';
import { triggerParcelCreated } from '@/lib/mail/triggers';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { notifyParcelConfirmed } from '@/lib/whatsapp/triggers/parcel';

const WS_URL = process.env.WEBSOCKET_URL || 'http://localhost:3001';
const WS_SECRET = process.env.WEBSOCKET_SECRET ?? '';

async function broadcastToNearbyAgents(event: string, data: any, lat: number, lng: number, radiusKm: number) {
  try {
    await fetch(`${WS_URL}/internal/emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ws-secret': WS_SECRET },
      body: JSON.stringify({ event, data, targetLat: lat, targetLng: lng, radiusKm, roles: ['agent'] }),
      signal: AbortSignal.timeout(3000),
    });
  } catch (e) {
    logger.warn('[WS] Agent proximity broadcast failed', { route: '/api/services/parcel/create', extra: { error: (e as Error).message } });
  }
}

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const authUserId = authResult.decoded.uid;

  const authHeader = request.headers.get('Authorization');
  const payload = await request.json();

  // 1. Try Railway parcel microservice
  const upstream = await proxyToService(
    `${PARCEL_API_URL}/services/parcel/create`,
    'POST',
    authHeader,
    payload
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
    const {
      pickupLocation, dropoffLocation, price, pickupCoords, dropoffCoords,
      itemName, packageWeight, packageSize, deliverySpeed,
      promoId, promoCode, discount,
      routeDistanceMeters, routeDurationSeconds, routePolyline,
      distanceFareXAF, baseFareXAF,
    } = payload;

    if (!pickupCoords || !dropoffCoords) {
      return NextResponse.json({ error: 'INVALID_MANIFEST', message: 'Geospatial telemetry nodes required.' }, { status: 400 });
    }

    const userDoc = await db.collection('users').doc(authUserId).get();
    const userData = userDoc.data() || {};
    const userName = `${userData.firstName || 'User'} ${userData.lastName || ''}`.trim();

    const parcelRef = db.collection('parcels').doc();
    const trackingId = `EAT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const publicId = await generatePublicId('parcel');

    const parcelData: Record<string, any> = {
      id: parcelRef.id,
      publicId,
      trackingId,
      userId: authUserId,
      pickupLocation,
      dropoffLocation,
      pickupCoords,
      dropoffCoords,
      itemName: itemName || 'Standard Package',
      packageWeight: packageWeight || 1,
      packageSize: packageSize || 'medium',
      deliverySpeed: deliverySpeed || 'eco',
      price: price || 0,
      status: 'requested',
      paymentStatus: 'pending',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      // ── Live route metadata captured from Google Directions API
      //    on the parcel page; powers the live tracking card.
      ...(typeof routeDistanceMeters  === 'number' && { routeDistanceMeters }),
      ...(typeof routeDurationSeconds === 'number' && { routeDurationSeconds }),
      ...(typeof routePolyline        === 'string' && routePolyline && { routePolyline }),
      ...(typeof distanceFareXAF      === 'number' && { distanceFareXAF }),
      ...(typeof baseFareXAF          === 'number' && { baseFareXAF }),
      // Promo metadata (already client-validated)
      ...(promoId   && { promoId   }),
      ...(promoCode && { promoCode }),
      ...(typeof discount === 'number' && { discount }),
    };

    await parcelRef.set(parcelData);

    // WhatsApp pickup confirmation (fire-and-forget)
    notifyParcelConfirmed({
      id: parcelRef.id,
      trackingId,
      sender: { name: userName || 'Customer', phone: userData.phone || userData.phoneNumber || '' },
      recipient: {
        name: payload.receiverName || payload.recipientName || 'Recipient',
        phone: payload.receiverPhone || payload.recipientPhone || '',
      },
      pickupAddress: pickupLocation || '',
      deliveryAddress: dropoffLocation || '',
      parcelSize: packageSize || 'medium',
      estimatedDelivery: '1–2 hours',
      deliveryFee: `XAF ${Number(price || 0).toLocaleString()}`,
      currency: 'XAF',
    }).catch(err => logger.warn('[Parcel/Create] WhatsApp trigger failed', { extra: { error: err.message } }));

    // Auto-assign nearest available agent
    try {
      const coords = { lat: pickupCoords.lat, lng: pickupCoords.lng };
      const agentsSnap = await db.collection('agents')
        .where('isOnline', '==', true)
        .where('availability', '==', 'available')
        .get();

      if (!agentsSnap.empty) {
        const rankedAgents = agentsSnap.docs.map(doc => {
          const data = doc.data();
          const dist = haversineDistance(
            { latitude: coords.lat, longitude: coords.lng },
            { latitude: data.location?.latitude || 0, longitude: data.location?.longitude || 0 }
          );
          return { id: doc.id, ref: doc.ref, dist, data };
        }).sort((a, b) => a.dist - b.dist);

        const bestAgent = rankedAgents[0];

        await db.runTransaction(async (tx) => {
          const aSnap = await tx.get(bestAgent.ref);
          const pSnap = await tx.get(parcelRef);

          if (aSnap.data()?.availability === 'available' && pSnap.data()?.status === 'requested') {
            const chatRef = db.collection('chats').doc();
            tx.set(chatRef, {
              id: chatRef.id,
              participants: [authUserId, bestAgent.id],
              participantsData: {
                [authUserId]: { name: userName, role: 'user', avatarUrl: userData.photoURL || '' },
                [bestAgent.id]: { name: `${bestAgent.data.firstName} ${bestAgent.data.lastName}`, role: 'agent', avatarUrl: bestAgent.data.photoUrl || '' }
              },
              parcelId: parcelRef.id,
              category: 'logistics',
              createdAt: Timestamp.now(),
              updatedAt: Timestamp.now(),
              lastMessage: null
            });
            tx.update(parcelRef, { agentId: bestAgent.id, chatId: chatRef.id, status: 'assigned', assignedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
            tx.update(bestAgent.ref, { availability: 'busy', currentJobId: parcelRef.id, jobType: 'parcel', updatedAt: FieldValue.serverTimestamp() });
          }
        });
      }
    } catch (assignError) {
      logger.warn('[Parcel/Create] Auto-assign skipped', { route: '/api/services/parcel/create', extra: { error: (assignError as Error).message } });
    }

    // Read proximity radius from settings (default 20km for agents)
    let agentRadiusKm = 20;
    try {
      const proximitySnap = await db.collection('system/settings/proximity').doc('config').get();
      agentRadiusKm = proximitySnap.data()?.agentRadiusKm || 20;
    } catch { /* use default */ }

    // Broadcast parcel to all nearby agents within radius via WebSocket
    if (pickupCoords?.lat && pickupCoords?.lng) {
      await broadcastToNearbyAgents(
        'parcel_assigned',
        { ...parcelData, trackingId },
        pickupCoords.lat,
        pickupCoords.lng,
        agentRadiusKm
      );
    }

    // Fire parcel confirmation email (non-blocking)
    if (userData.email) {
      triggerParcelCreated({
        recipientEmail: userData.email,
        status: 'confirmed',
        userName: userName || 'Customer',
        bookingId: parcelRef.id,
        referenceCode: trackingId,
        senderName: payload.senderName || userName,
        senderPhone: payload.senderPhone || userData.phone || 'N/A',
        receiverName: payload.receiverName || 'Recipient',
        receiverPhone: payload.receiverPhone || 'N/A',
        pickupLocation,
        dropoffLocation,
        parcelDescription: `${itemName || 'Standard Package'} · ${packageWeight || 1} kg`,
        totalAmount: Number(price || 0),
        paymentMethod: payload.paymentMethod === 'wallet' ? 'EataPay (Wallet)' : (payload.paymentMethod || 'Mobile Money'),
        trackingUrl: `${process.env.NEXT_PUBLIC_APP_URL || ''}/track/${trackingId}`,
      }).catch(err => logger.warn('[Parcel/Create] Email trigger failed', { extra: { error: err.message } }));
    }

    /* Notify assigned agent via WhatsApp + FCM (non-blocking) */
    try {
      const updatedParcel = await db.collection('parcels').doc(parcelRef.id).get();
      const agentId: string | undefined = updatedParcel.data()?.agentId;
      if (agentId) {
        const distKm = pickupCoords?.lat && pickupCoords?.lng ? 0 : 0;
        fetchUserForNotification(agentId).then(u => {
          if (u) notifyUser(u, ['whatsapp', 'fcm'], NotificationEvent.DRIVER_JOB_ALERT, {
            pickupAddress: pickupLocation || '',
            distance: distKm,
            reward: Number(price || 0),
          }).catch(() => {});
        }).catch(() => {});
      }
    } catch { /* non-fatal */ }

    // Unified notify: customer + dispatch roles (matrix). Fire-and-forget.
    import('@/lib/notify/order-workflow').then((m) =>
      m.emitOrderEvent({ collection: 'parcels', docId: parcelRef.id, event: 'order.placed' }).catch(() => {}),
    ).catch(() => {});

    return NextResponse.json({ success: true, id: parcelRef.id, trackingId, status: 'requested' });

  } catch (error) {
    logger.error('[Parcel/Create] Operation failed', { route: '/api/services/parcel/create', extra: { error: (error as Error).message } });
    return NextResponse.json({ error: 'INTERNAL_CORE_FAILURE', message: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
