
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { haversineDistance } from '@/lib/utils';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Mission Dispatch Authority.
 * Ranks and assigns the nearest available partner to a manifest.
 */
export async function POST(request: NextRequest) {
  try {
    const { serviceId, type } = await request.json();

    if (!serviceId || !type) {
      return NextResponse.json({ error: "Missing dispatch parameters." }, { status: 400 });
    }

    const db = getDb();
    const collectionMap: Record<string, string> = {
        ride: 'rides',
        food: 'food_orders',
        parcel: 'parcels'
    };

    const serviceRef = db.collection(collectionMap[type]).doc(serviceId);
    const serviceSnap = await serviceRef.get();

    if (!serviceSnap.exists) {
        return NextResponse.json({ error: "Manifest node not found." }, { status: 404 });
    }

    const serviceData = serviceSnap.data()!;
    const pickupCoords = serviceData.pickupCoords || serviceData.location; // Handle different naming schemas

    if (!pickupCoords) {
        return NextResponse.json({ error: "Geospatial telemetry missing from manifest." }, { status: 400 });
    }

    // 1. Identify Target Workforce
    const workerCollection = type === 'ride' ? 'drivers' : 'agents';
    const workersSnap = await db.collection(workerCollection)
        .where('isOnline', '==', true)
        .where('availability', '==', 'available')
        .get();

    if (workersSnap.empty) {
        return NextResponse.json({ error: "NO_PARTNERS_ONLINE", message: "Scanning grid... no available units found." }, { status: 404 });
    }

    // 2. Proximity Ranking
    const rankedWorkers = workersSnap.docs
        .map(doc => {
            const data = doc.data();
            const dist = haversineDistance(
                { latitude: pickupCoords.latitude || pickupCoords.lat, longitude: pickupCoords.longitude || pickupCoords.lng },
                { latitude: data.location?.latitude || 0, longitude: data.location?.longitude || 0 }
            );
            return { id: doc.id, data, dist };
        })
        .sort((a, b) => a.dist - b.dist);

    const targetWorker = rankedWorkers[0];

    // 3. Atomic Assignment Handshake
    const result = await db.runTransaction(async (tx) => {
        const workerRef = db.collection(workerCollection).doc(targetWorker.id);
        const sSnap = await tx.get(serviceRef);
        const wSnap = await tx.get(workerRef);

        if (sSnap.data()?.status === 'assigned' || sSnap.data()?.status === 'matched') {
            throw new Error("Mission already claimed during handshake.");
        }

        const workerIdField = type === 'ride' ? 'driverId' : 'agentId';
        const nextStatus = type === 'ride' ? 'matched' : (type === 'parcel' ? 'assigned' : 'out_for_delivery');

        tx.update(serviceRef, {
            [workerIdField]: targetWorker.id,
            status: nextStatus,
            assignedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp()
        });

        tx.update(workerRef, {
            availability: 'busy',
            currentJobId: serviceId,
            updatedAt: FieldValue.serverTimestamp()
        });

        return { success: true, partnerId: targetWorker.id };
    });

    // Unified notify: customer + assigned partner. Fire-and-forget.
    import('@/lib/notify/order-workflow').then((m) =>
      m.emitOrderEvent({
        collection: collectionMap[type] as 'rides' | 'food_orders' | 'parcels',
        docId: serviceId,
        event: 'order.assigned',
      }).catch(() => {}),
    ).catch(() => {});

    return NextResponse.json(result);

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
