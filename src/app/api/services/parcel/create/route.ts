import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Parcel Mission Creation & Auto-Dispatch Node.
 * Initializes logistics manifest and immediately triggers agent assignment.
 * Enforces identity verification via Firebase Admin SDK.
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
            const { haversineDistance } = await import('@/lib/utils');
            
            // Proximity Ranking
            const rankedAgents = agentsSnap.docs.map(doc => {
                const data = doc.data();
                const dist = haversineDistance(
                    { latitude: coords.lat, longitude: coords.lng },
                    { latitude: data.location?.latitude || 0, longitude: data.location?.longitude || 0 }
                );
                return { id: doc.id, ref: doc.ref, dist };
            }).sort((a, b) => a.dist - b.dist);

            const bestAgent = rankedAgents[0];

            // Execute Atomic Handshake Transaction
            await db.runTransaction(async (tx) => {
                const aSnap = await tx.get(bestAgent.ref);
                const pSnap = await tx.get(parcelRef);

                if (aSnap.data()?.availability === 'available' && pSnap.data()?.status === 'requested') {
                    tx.update(parcelRef, {
                        agentId: bestAgent.id,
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
