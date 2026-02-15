
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { findNearestAvailableAgent, lockAgentAndAssign } from '@/lib/logistics-sync';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Parcel Mission Creation & Auto-Dispatch Node.
 * Initializes logistics manifest and immediately triggers agent assignment.
 */
export async function POST(request: NextRequest) {
  try {
    const { userId, pickupLocation, dropoffLocation, price, pickupCoords, dropoffCoords, itemName, packageWeight } = await request.json();

    if (!userId || !pickupCoords || !dropoffCoords) {
      return NextResponse.json({ error: "Missing required mission parameters." }, { status: 400 });
    }

    const db = getDb();
    const parcelRef = db.collection('parcels').doc();
    const trackingId = `EAT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const parcelData = {
        id: parcelRef.id,
        trackingId,
        userId,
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

    // 1. Initialize Manifest
    await parcelRef.set(parcelData);

    // 2. Trigger Auto-Assignment Protocol
    // We use the adminDb (Server SDK) to find and lock the nearest agent
    try {
        // Adapt pickupCoords format if necessary for haversine helper
        const coords = { lat: pickupCoords.latitude || pickupCoords.lat, lng: pickupCoords.longitude || pickupCoords.lng };
        
        // Use standard Firestore SDK via Admin for the query
        const agentsSnap = await db.collection('agents')
            .where('isOnline', '==', true)
            .where('availability', '==', 'available')
            .get();

        if (!agentsSnap.empty) {
            // Manual sort since where() doesn't support distance natively without GeoFirestore
            const { haversineDistance } = await import('@/lib/utils');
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
                if (aSnap.data()?.availability === 'available') {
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
        console.warn("[Parcel Create] Auto-assign failed, parcel remains in 'requested' state:", assignError);
    }

    return NextResponse.json({ success: true, id: parcelRef.id, trackingId, status: 'requested' });

  } catch (error: any) {
    console.error("[Parcel API] Create Fatal Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
