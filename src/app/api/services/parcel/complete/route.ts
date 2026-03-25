import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { PARCEL_API_URL, proxyToService } from '@/lib/api-config';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  const body = await request.json();
  const { parcelId } = body;

  if (!parcelId) {
    return NextResponse.json({ error: "Missing parcelId." }, { status: 400 });
  }

  // 1. Try Railway parcel microservice
  const upstream = await proxyToService(
    `${PARCEL_API_URL}/services/parcel/complete`,
    'POST',
    authHeader,
    body
  );

  if (upstream) {
    if (upstream.ok) {
      const data = await upstream.json();
      console.log('[Parcel/Complete] Handled by Railway microservice');
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  // 2. Fallback: internal Firebase Admin SDK
  console.log('[Parcel/Complete] Railway unavailable — using Firebase fallback');
  const db = getDb();

  try {
    await db.runTransaction(async (tx) => {
      const parcelRef = db.collection('parcels').doc(parcelId);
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
        tx.update(agentRef, { availability: 'available', currentJobId: null, updatedAt: FieldValue.serverTimestamp() });
      }
    });

    return NextResponse.json({ success: true, status: "completed" });

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
