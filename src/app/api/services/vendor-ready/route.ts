
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyToken } from '@/lib/api-auth';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Vendor Protocol Node.
 * Transitions food orders to 'ready' and initiates logistics dispatch.
 */
export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

  try {
    const { orderId } = await request.json();

    if (!orderId) {
      return NextResponse.json({ error: "Missing order ID." }, { status: 400 });
    }

    const db = getDb();
    const orderRef = db.collection('food_orders').doc(orderId);
    const orderSnap = await orderRef.get();

    if (!orderSnap.exists) {
        return NextResponse.json({ error: "Order manifest not found." }, { status: 404 });
    }

    // 1. Update Manifest State
    await orderRef.update({
        status: 'ready',
        readyAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
    });

    // 2. Unified notify: customer (order confirmed / being prepared).
    runInBackground(async () => {
      const m = await import('@/lib/notify/order-workflow');
      await m.emitOrderEvent({ collection: 'food_orders', docId: orderId, event: 'order.confirmed' });
    }, 'services/vendor-ready:notify');

    // 3. Trigger Auto-Assignment Proxy
    // In a production environment, this would ideally be an internal service call
    // Here we return instructions for the client to hit /services/assign
    return NextResponse.json({ 
        success: true, 
        message: "Order ready. Initializing logistics dispatch.",
        triggerAssign: true,
        serviceType: 'food'
    });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
