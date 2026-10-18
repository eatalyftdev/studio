import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { requireAdmin } from '@/lib/api-auth';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if ('error' in authResult) return authResult.error;

  const body = await request.json();
  const { orderId, agentId } = body;

  if (!orderId || !agentId) {
    return NextResponse.json({ error: 'MISSING_PARAMS', message: 'orderId and agentId are required.' }, { status: 400 });
  }

  // Monolith: assignment executes in-app (no external microservice).
  const db = getDb();

  try {
    await db.runTransaction(async (tx) => {
      const orderRef = db.collection('food_orders').doc(orderId);
      const agentRef = db.collection('agents').doc(agentId);

      const oSnap = await tx.get(orderRef);
      const aSnap = await tx.get(agentRef);

      if (!oSnap.exists || !aSnap.exists) throw new Error("Manifest or Agent node invalid.");
      if (aSnap.data()?.availability !== 'available') throw new Error("Agent is currently busy with another delivery.");

      tx.update(orderRef, { agentId, status: 'out_for_delivery', adminOverride: true, updatedAt: FieldValue.serverTimestamp() });
      tx.update(agentRef, { availability: 'busy', currentJobId: orderId, jobType: 'food', updatedAt: FieldValue.serverTimestamp() });
    });

    // Unified notify: customer + assigned agent (Firebase fallback path only —
    // the upstream microservice owns notifications when it handles the call).
    runInBackground(async () => {
      const m = await import('@/lib/notify/order-workflow');
      await m.emitOrderEvent({ collection: 'food_orders', docId: orderId, event: 'order.assigned' });
    }, 'services/food/admin-assign:notify');

    return NextResponse.json({ success: true, message: "Administrative dispatch confirmed." });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
