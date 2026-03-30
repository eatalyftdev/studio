import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { haversineDistance } from '@/lib/utils';
import { PARCEL_API_URL, proxyToService } from '@/lib/api-config';
import { logger } from '@/lib/server-logger';

const WS_URL = process.env.WEBSOCKET_URL || 'http://localhost:3001';
const WS_SECRET = process.env.WEBSOCKET_SECRET || 'eatalyft-ws-secret';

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
  const authHeader = request.headers.get('Authorization');
  const token = authHeader?.split('Bearer ')[1];

  if (!token) {
    return NextResponse.json({ error: 'UNAUTHORIZED', message: 'Missing protocol credentials.' }, { status: 401 });
  }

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
      logger.info('[Parcel/Create] Handled by parcel microservice', { route: '/api/services/parcel/create' });
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  // 2. Fallback: internal Firebase Admin SDK
  logger.warn('[Parcel/Create] Parcel microservice unavailable — using Firebase fallback', { route: '/api/services/parcel/create' });
  const db = getDb();
  const auth = getAuth();

  try {
    const decodedToken = await auth.verifyIdToken(token);
    const authUserId = decodedToken.uid;
    const { userId, pickupLocation, dropoffLocation, price, pickupCoords, dropoffCoords, itemName, packageWeight } = payload;

    if (userId !== authUserId) {
      return NextResponse.json({ error: 'FORBIDDEN', message: 'Identity node mismatch.' }, { status: 403 });
    }

    if (!pickupCoords || !dropoffCoords) {
      return NextResponse.json({ error: 'INVALID_MANIFEST', message: 'Geospatial telemetry nodes required.' }, { status: 400 });
    }

    const userDoc = await db.collection('users').doc(authUserId).get();
    const userData = userDoc.data() || {};
    const userName = `${userData.firstName || 'User'} ${userData.lastName || ''}`.trim();

    const parcelRef = db.collection('parcels').doc();
    const trackingId = `EAT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const parcelData: Record<string, any> = {
      id: parcelRef.id,
      trackingId,
      userId: authUserId,
      pickupLocation,
      dropoffLocation,
      pickupCoords,
      dropoffCoords,
      itemName: itemName || 'Standard Package',
      packageWeight: packageWeight || 1,
      price: price || 0,
      status: 'requested',
      paymentStatus: 'pending',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    };

    await parcelRef.set(parcelData);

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

    return NextResponse.json({ success: true, id: parcelRef.id, trackingId, status: 'requested' });

  } catch (error) {
    logger.error('[Parcel/Create] Operation failed', { route: '/api/services/parcel/create', extra: { error: (error as Error).message } });
    return NextResponse.json({ error: 'INTERNAL_CORE_FAILURE', message: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
