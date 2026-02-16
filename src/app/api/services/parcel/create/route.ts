import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { haversineDistance } from '@/lib/utils';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Parcel Mission Creation & Auto-Dispatch Node.
 * Initializes logistics manifest and immediately triggers agent assignment.
 * Automatically establishes a secure chat session between User and Agent.
 */
export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();

  try {
    // 1. Identity Audit
    const authHeader = request.headers.get('Authorization');
    const token = authHeader?.split('Bearer ')[1];
    
    if (!token) {
        return NextResponse.json({ error: 'UNAUTHORIZED', message: 'Missing protocol credentials.' }, { status: 401 });
    }

    const decodedToken = await auth.verifyIdToken(token);
    const authUserId = decodedToken.uid;

    // 2. Payload Extraction
    const payload = await request.json();
    const { userId, pickupLocation, dropoffLocation, price, pickupCoords, dropoffCoords, itemName, packageWeight } = payload;

    if (userId !== authUserId) {
        return NextResponse.json({ error: 'FORBIDDEN', message: 'Identity node mismatch.' }, { status: 403 });
    }

    if (!pickupCoords || !dropoffCoords) {
      return NextResponse.json({ error: 'INVALID_MANIFEST', message: 'Geospatial telemetry nodes required.' }, { status: 400 });
    }

    // Fetch User Identity for Chat Sync
    const userDoc = await db.collection('users').doc(authUserId).get();
    const userData = userDoc.data() || {};
    const userName = `${userData.firstName || 'User'} ${userData.lastName || ''}`.trim();

    const parcelRef = db.collection('parcels').doc();
    const trackingId = `EAT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const parcelData = {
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

    // 3. Initialize Manifest
    await parcelRef.set(parcelData);

    // 4. Trigger Auto-Assignment Protocol
    try {
        const coords = { lat: pickupCoords.lat, lng: pickupCoords.lng };
        
        // Scan for online and available agents
        const agentsSnap = await db.collection('agents')
            .where('isOnline', '==', true)
            .where('availability', '==', 'available')
            .get();

        if (!agentsSnap.empty) {
            // Proximity Ranking
            const rankedAgents = agentsSnap.docs.map(doc => {
                const data = doc.data();
                const dist = haversineDistance(
                    { latitude: coords.lat, longitude: coords.lng },
                    { latitude: data.location?.latitude || 0, longitude: data.location?.longitude || 0 }
                );
                return { id: doc.id, ref: doc.ref, dist, data };
            }).sort((a, b) => a.dist - b.dist);

            const bestAgent = rankedAgents[0];

            // Execute Atomic Handshake Transaction
            await db.runTransaction(async (tx) => {
                const aSnap = await tx.get(bestAgent.ref);
                const pSnap = await tx.get(parcelRef);

                if (aSnap.data()?.availability === 'available' && pSnap.data()?.status === 'requested') {
                    
                    // Initialize Secure Chat Node
                    const chatRef = db.collection('chats').doc();
                    tx.set(chatRef, {
                        id: chatRef.id,
                        participants: [authUserId, bestAgent.id],
                        participantsData: {
                            [authUserId]: { 
                                name: userName, 
                                role: 'user',
                                avatarUrl: userData.photoURL || ''
                            },
                            [bestAgent.id]: { 
                                name: `${bestAgent.data.firstName} ${bestAgent.data.lastName}`, 
                                role: 'agent',
                                avatarUrl: bestAgent.data.photoUrl || ''
                            }
                        },
                        parcelId: parcelRef.id,
                        category: 'logistics',
                        createdAt: Timestamp.now(),
                        updatedAt: Timestamp.now(),
                        lastMessage: null
                    });

                    tx.update(parcelRef, {
                        agentId: bestAgent.id,
                        chatId: chatRef.id,
                        status: 'assigned',
                        assignedAt: FieldValue.serverTimestamp(),
                        updatedAt: FieldValue.serverTimestamp()
                    });

                    tx.update(bestAgent.ref, {
                        availability: 'busy',
                        currentJobId: parcelRef.id,
                        jobType: 'parcel',
                        updatedAt: FieldValue.serverTimestamp()
                    });
                }
            });
        }
    } catch (assignError) {
        console.warn("[Logistics Authority] Auto-assign failed, parcel remains requested:", assignError);
    }

    return NextResponse.json({ success: true, id: parcelRef.id, trackingId, status: 'requested' });

  } catch (error: any) {
    console.error("[Logistics Authority] Fatal Node Failure:", error.message);
    return NextResponse.json({ error: 'INTERNAL_CORE_FAILURE', message: error.message }, { status: 500 });
  }
}
