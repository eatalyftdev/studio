
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Parcel Mission Finalization Node.
 * Terminal status update and agent availability release.
 */
export async function POST(request: NextRequest) {
  try {
    const { parcelId } = await request.json();

    if (!parcelId) {
      return NextResponse.json({ error: "Missing parcelId." }, { status: 400 });
    }

    const db = getDb();
    const parcelRef = db.collection('parcels').doc(parcelId);
    
    await db.runTransaction(async (tx) => {
        const pSnap = await tx.get(parcelRef);
        if (!pSnap.exists) throw new Error("Parcel manifest not found.");
        
        const data = pSnap.data()!;
        
        tx.update(parcelRef, {
            status: 'delivered',
            completedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp()
        });

        if (data.agentId) {
            const agentRef = db.collection('agents').doc(data.agentId);
            tx.update(agentRef, {
                availability: 'available',
                currentJobId: null,
                updatedAt: FieldValue.serverTimestamp()
            });
        }
    });

    return NextResponse.json({ success: true, status: "completed" });

  } catch (error: any) {
    console.error("[Parcel API] Complete Node Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
