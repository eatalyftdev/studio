import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * @fileOverview REST API: Ride Acceptance Protocol.
 * Transactional pilot assignment using Admin SDK.
 * Initializes secure chat session between Rider and Pilot.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();
  
  if (!db || !auth) {
      console.error("[Accept API] Fatal: Firebase services unavailable.");
      return NextResponse.json({ 
          error: 'DATABASE_OFFLINE', 
          message: 'The authority hub is currently inaccessible.' 
      }, { status: 503 });
  }

  try {
    const authHeader = request.headers.get('Authorization');
    const token = authHeader?.split('Bearer ')[1];
    if (!token) {
        return NextResponse.json({ error: 'UNAUTHORIZED', message: 'Missing credentials.' }, { status: 401 });
    }

    let decodedToken;
    try {
        decodedToken = await auth.verifyIdToken(token);
    } catch (tokenErr: any) {
        return NextResponse.json({ error: 'AUTH_FAILED', message: 'Invalid token node.' }, { status: 401 });
    }

    const driverId = decodedToken.uid;
    const body = await request.json();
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
        
        if (ride.status !== 'searching' || ride.driverId) {
            throw new Error("Mission already claimed by another pilot.");
        }

        const driver = driverSnap.data();
        if (!driver || driver.availability !== 'available') {
            throw new Error("Pilot node is currently busy or offline.");
        }

        // 1. Fetch Participant Identities for Chat Sync
        const userRef = db.collection('users').doc(ride.userId);
        const userSnap = await tx.get(userRef);
        const userData = userSnap.data() || {};

        // 2. Initialize Secure Chat Node
        const chatRef = db.collection('chats').doc();
        tx.set(chatRef, {
            id: chatRef.id,
            participants: [ride.userId, driverId],
            participantsData: {
                [ride.userId]: { 
                    name: `${userData.firstName || 'Rider'} ${userData.lastName || ''}`.trim(), 
                    role: 'user',
                    avatarUrl: userData.photoURL || ''
                },
                [driverId]: { 
                    name: `${driver.firstName || 'Pilot'} ${driver.lastName || ''}`.trim(), 
                    role: 'driver',
                    avatarUrl: driver.photoUrl || ''
                }
            },
            rideId: rideId,
            category: 'mobility',
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
            lastMessage: null
        });

        // 3. Atomic Update: Link Pilot and Chat to Manifest
        tx.update(rideRef, {
            status: 'matched',
            driverId: driverId,
            chatId: chatRef.id,
            assignedAt: Timestamp.now(),
            updatedAt: Timestamp.now()
        });

        // 4. Update Grid Status
        tx.update(driverRef, {
            availability: 'busy',
            currentJobId: rideId,
            updatedAt: Timestamp.now()
        });

        // 5. Finalize Request Nodes
        const requestsSnap = await db.collection('driver_requests')
            .where('rideId', '==', rideId)
            .get();
            
        requestsSnap.forEach(doc => {
            if (doc.data().driverId === driverId) {
                tx.update(doc.ref, { status: 'accepted', updatedAt: Timestamp.now() });
            } else {
                tx.update(doc.ref, { status: 'expired', updatedAt: Timestamp.now() });
            }
        });

        return { success: true, chatId: chatRef.id };
    });

    return NextResponse.json(result);

  } catch (error: any) {
    console.error("[Authority] Acceptance Failure:", error.message);
    return NextResponse.json({ 
        error: 'HANDSHAKE_FAILED', 
        message: error.message 
    }, { status: 500 });
  }
}
