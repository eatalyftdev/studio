import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { FOOD_API_URL, proxyToService } from '@/lib/api-config';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  const body = await request.json();
  const { orderId, agentId } = body;

  if (!orderId || !agentId) {
    return NextResponse.json({ error: "Missing dispatch parameters." }, { status: 400 });
  }

  // 1. Try Railway food microservice
  const upstream = await proxyToService(
    `${FOOD_API_URL}/services/food/admin-assign`,
    'POST',
    authHeader,
    body
  );

  if (upstream) {
    if (upstream.ok) {
      const data = await upstream.json();
      console.log('[Food/AdminAssign] Handled by Railway microservice');
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  // 2. Fallback: internal Firebase Admin SDK
  console.log('[Food/AdminAssign] Railway unavailable — using Firebase fallback');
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

    return NextResponse.json({ success: true, message: "Administrative dispatch confirmed." });

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
