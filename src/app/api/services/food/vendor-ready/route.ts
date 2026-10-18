import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyToken } from '@/lib/api-auth';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Food Mission Ready Node.
 * Vendor signals preparation complete. Triggers the logistics matching engine.
 */
export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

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

    // Unified notify: customer (order confirmed / being prepared).
    runInBackground(async () => {
      const m = await import('@/lib/notify/order-workflow');
      await m.emitOrderEvent({ collection: 'food_orders', docId: orderId, event: 'order.confirmed' });
    }, 'services/food/vendor-ready:notify');

    // In a production microservice, this would trigger an async task to /services/assign
    // For this prototype, we return the instruction to the client.
    return NextResponse.json({ 
        success: true, 
        status: "ready_for_dispatch",
        message: "Order marked ready. Initialize agent assignment." 
    });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
