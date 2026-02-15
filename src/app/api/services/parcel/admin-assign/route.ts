import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Parcel Admin Dispatch Override.
 */
export async function POST(request: NextRequest) {
  try {
    const { parcelId, agentId } = await request.json();

    const db = getDb();
    
    await db.runTransaction(async (tx) => {
        const parcelRef = db.collection('parcels').doc(parcelId);
        const agentRef = db.collection('agents').doc(agentId);

        const pSnap = await tx.get(parcelRef);
        const aSnap = await tx.get(agentRef);

        if (!pSnap.exists || !aSnap.exists) throw new Error("Manifest or Agent node invalid.");

        tx.update(parcelRef, {
            agentId: agentId,
            status: 'assigned',
            adminOverride: true,
            updatedAt: FieldValue.serverTimestamp()
        });

        tx.update(agentRef, {
            availability: 'busy',
            currentJobId: parcelId,
            jobType: 'parcel',
            updatedAt: FieldValue.serverTimestamp()
        });
    });

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error("[Parcel API] Admin Dispatch Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
