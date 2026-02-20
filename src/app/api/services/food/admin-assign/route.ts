import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Food Admin Dispatch Override.
 * Privileged node to force agent pairing.
 * Enforces One-Active-Job protocol.
 */
export async function POST(request: NextRequest) {
  try {
    const { orderId, agentId } = await request.json();

    if (!orderId || !agentId) {
      return NextResponse.json({ error: "Missing dispatch parameters." }, { status: 400 });
    }

    const db = getDb();
    
    await db.runTransaction(async (tx) => {
        const orderRef = db.collection('food_orders').doc(orderId);
        const agentRef = db.collection('agents').doc(agentId);

        const oSnap = await tx.get(orderRef);
        const aSnap = await tx.get(agentRef);

        if (!oSnap.exists || !aSnap.exists) throw new Error("Manifest or Agent node invalid.");

        // STRICT CHECK: Ensure agent is not busy
        if (aSnap.data()?.availability !== 'available') {
            throw new Error("Agent is currently busy with another delivery.");
        }

        tx.update(orderRef, {
            agentId: agentId,
            status: 'out_for_delivery',
            adminOverride: true,
            updatedAt: FieldValue.serverTimestamp()
        });

        tx.update(agentRef, {
            availability: 'busy',
            currentJobId: orderId,
            jobType: 'food',
            updatedAt: FieldValue.serverTimestamp()
        });
    });

    return NextResponse.json({ success: true, message: "Administrative dispatch confirmed." });

  } catch (error: any) {
    console.error("[Food API] Admin Dispatch Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
