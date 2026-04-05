import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { RIDE_API_URL, proxyToService } from '@/lib/api-config';
import { logger } from '@/lib/server-logger';
import { verifyToken } from '@/lib/api-auth';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  const token = authHeader?.split('Bearer ')[1];

  if (!token) {
    return NextResponse.json({ error: 'UNAUTHORIZED', message: 'Missing credentials.' }, { status: 401 });
  }

  const body = await request.json();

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
      logger.info('[Rides/Accept] Handled by rides microservice', { route: '/api/rides/accept' });
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  // 2. Fallback: internal Firebase Admin SDK
  logger.warn('[Rides/Accept] Rides microservice unavailable — using Firebase fallback', { route: '/api/rides/accept' });
  const db = getDb();
  const auth = getAuth();

  if (!db || !auth) {
    return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'The authority hub is currently inaccessible.' }, { status: 503 });
  }

  try {
    let decodedToken;
    try {
      decodedToken = await auth.verifyIdToken(token);
    } catch {
      return NextResponse.json({ error: 'AUTH_FAILED', message: 'Invalid token node.' }, { status: 401 });
    }

    const driverId = decodedToken.uid;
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

      return { success: true, chatId: chatRef.id };
    });

    return NextResponse.json(result);

  } catch (error) {
    logger.error('[Rides/Accept] Operation failed', { route: '/api/rides/accept', extra: { error: (error as Error).message } });
    return NextResponse.json({ error: 'HANDSHAKE_FAILED', message: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
