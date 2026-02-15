import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Food Mission Completion Node.
 * Terminal manifest update and partner release.
 */
export async function POST(request: NextRequest) {
  try {
    const { orderId } = await request.json();

    const db = getDb();
    const orderRef = db.collection('food_orders').doc(orderId);
    
    await db.runTransaction(async (tx) => {
        const oSnap = await tx.get(orderRef);
        if (!oSnap.exists) throw new Error("Order not found.");
        
        const data = oSnap.data()!;
        
        tx.update(orderRef, {
            status: 'delivered',
            completedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp()
        });

        if (data.agentId) {
            tx.update(db.collection('agents').doc(data.agentId), {
                availability: 'available',
                currentJobId: null,
                updatedAt: FieldValue.serverTimestamp()
            });
        }
    });

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error("[Food API] Complete Node Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
