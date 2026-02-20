import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Parcel Admin Dispatch Node.
 * High-authority override to manually pair an agent with a manifest.
 * Enforces One-Active-Job protocol.
 */
export async function POST(request: NextRequest) {
  try {
    const { parcelId, agentId } = await request.json();

    if (!parcelId || !agentId) {
      return NextResponse.json({ error: "Missing dispatch parameters." }, { status: 400 });
    }

    const db = getDb();
    
    await db.runTransaction(async (tx) => {
        const parcelRef = db.collection('parcels').doc(parcelId);
        const agentRef = db.collection('agents').doc(agentId);

        const pSnap = await tx.get(parcelRef);
        const aSnap = await tx.get(agentRef);

        if (!pSnap.exists || !aSnap.exists) throw new Error("Manifest or Agent node invalid.");

        // STRICT CHECK: Ensure agent is not busy
        if (aSnap.data()?.availability !== 'available') {
            throw new Error("Agent is currently busy with another parcel.");
        }

        const pData = pSnap.data()!;
        const aData = aSnap.data()!;

        // Fetch User for Chat Sync
        const userSnap = await tx.get(db.collection('users').doc(pData.userId));
        const userData = userSnap.data() || {};

        // Initialize Chat Node
        const chatRef = db.collection('chats').doc();
        tx.set(chatRef, {
            id: chatRef.id,
            participants: [pData.userId, agentId],
            participantsData: {
                [pData.userId]: { 
                    name: `${userData.firstName || 'User'} ${userData.lastName || ''}`.trim(), 
                    role: 'user',
                    avatarUrl: userData.photoURL || ''
                },
                [agentId]: { 
                    name: `${aData.firstName} ${aData.lastName}`, 
                    role: 'agent',
                    avatarUrl: aData.photoUrl || ''
                }
            },
            parcelId: parcelId,
            category: 'logistics',
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
            lastMessage: null
        });

        tx.update(parcelRef, {
            agentId: agentId,
            chatId: chatRef.id,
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

    return NextResponse.json({ success: true, status: "admin_assigned" });

  } catch (error: any) {
    console.error("[Parcel API] Admin Dispatch Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
