import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Food Mission Ready Node.
 * Vendor signals preparation complete. Triggers the logistics matching engine.
 */
export async function POST(request: NextRequest) {
  try {
    const { orderId } = await request.json();

    if (!orderId) {
      return NextResponse.json({ error: "Missing orderId." }, { status: 400 });
    }

    const db = getDb();
    const orderRef = db.collection('food_orders').doc(orderId);
    
    await orderRef.update({
        status: 'ready',
        readyAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
    });

    // In a production microservice, this would trigger an async task to /services/assign
    // For this prototype, we return the instruction to the client.
    return NextResponse.json({ 
        success: true, 
        status: "ready_for_dispatch",
        message: "Order marked ready. Initialize agent assignment." 
    });

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
