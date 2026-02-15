
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Mission Finalization Node.
 * Handles manifest termination and partner availability release.
 */
export async function POST(request: NextRequest) {
  try {
    const { serviceId, type } = await request.json();

    if (!serviceId || !type) {
      return NextResponse.json({ error: "Missing completion parameters." }, { status: 400 });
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
        return NextResponse.json({ error: "Manifest not found." }, { status: 404 });
    }

    const data = serviceSnap.data()!;
    const partnerId = data.driverId || data.agentId;
    const partnerCollection = type === 'ride' ? 'drivers' : 'agents';

    await db.runTransaction(async (tx) => {
        // 1. Mark Manifest as Completed
        tx.update(serviceRef, {
            status: type === 'food' || type === 'parcel' ? 'delivered' : 'completed',
            completedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp()
        });

        // 2. Release Partner Node
        if (partnerId) {
            const partnerRef = db.collection(partnerCollection).doc(partnerId);
            tx.update(partnerRef, {
                availability: 'available',
                currentJobId: null,
                updatedAt: FieldValue.serverTimestamp()
            });
        }
    });

    return NextResponse.json({ success: true, message: "Mission manifest finalized." });

  } catch (error: any) {
    console.error("[Service Complete] Finalization Failed:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
