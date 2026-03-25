import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { haversineDistance } from '@/lib/utils';
import { PARCEL_API_URL, proxyToService } from '@/lib/api-config';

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
      console.log('[Parcel/Create] Handled by Railway microservice');
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  // 2. Fallback: internal Firebase Admin SDK
  console.log('[Parcel/Create] Railway unavailable — using Firebase fallback');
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
      console.warn("[Parcel/Create] Auto-assign skipped:", assignError);
    }

    return NextResponse.json({ success: true, id: parcelRef.id, trackingId, status: 'requested' });

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: 'INTERNAL_CORE_FAILURE', message: (error as Error).message }, { status: 500 });
  }
}
