import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { PARCEL_API_URL, proxyToService } from '@/lib/api-config';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  const body = await request.json();
  const { parcelId, agentId } = body;

  if (!parcelId || !agentId) {
    return NextResponse.json({ error: "Missing dispatch parameters." }, { status: 400 });
  }

  // 1. Try Railway parcel microservice
  const upstream = await proxyToService(
    `${PARCEL_API_URL}/services/parcel/admin-assign`,
    'POST',
    authHeader,
    body
  );

  if (upstream) {
    if (upstream.ok) {
      const data = await upstream.json();
      console.log('[Parcel/AdminAssign] Handled by Railway microservice');
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  // 2. Fallback: internal Firebase Admin SDK
  console.log('[Parcel/AdminAssign] Railway unavailable — using Firebase fallback');
  const db = getDb();

  try {
    await db.runTransaction(async (tx) => {
      const parcelRef = db.collection('parcels').doc(parcelId);
      const agentRef = db.collection('agents').doc(agentId);

      const pSnap = await tx.get(parcelRef);
      const aSnap = await tx.get(agentRef);

      if (!pSnap.exists || !aSnap.exists) throw new Error("Manifest or Agent node invalid.");
      if (aSnap.data()?.availability !== 'available') throw new Error("Agent is currently busy with another parcel.");

      const pData = pSnap.data()!;
      const aData = aSnap.data()!;

      const userSnap = await tx.get(db.collection('users').doc(pData.userId));
      const userData = userSnap.data() || {};

      const chatRef = db.collection('chats').doc();
      tx.set(chatRef, {
        id: chatRef.id,
        participants: [pData.userId, agentId],
        participantsData: {
          [pData.userId]: { name: `${userData.firstName || 'User'} ${userData.lastName || ''}`.trim(), role: 'user', avatarUrl: userData.photoURL || '' },
          [agentId]: { name: `${aData.firstName} ${aData.lastName}`, role: 'agent', avatarUrl: aData.photoUrl || '' }
        },
        parcelId,
        category: 'logistics',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        lastMessage: null
      });

      tx.update(parcelRef, { agentId, chatId: chatRef.id, status: 'assigned', adminOverride: true, updatedAt: FieldValue.serverTimestamp() });
      tx.update(agentRef, { availability: 'busy', currentJobId: parcelId, jobType: 'parcel', updatedAt: FieldValue.serverTimestamp() });
    });

    return NextResponse.json({ success: true, status: "admin_assigned" });

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
