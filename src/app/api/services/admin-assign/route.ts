import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { requireAdmin } from '@/lib/api-auth';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview High-Authority Admin Dispatch Node.
 * Bypasses standard availability logic to force mission pairing.
 * Now enforces the One-Active-Job rule.
 */
export async function POST(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if ('error' in authResult) return authResult.error;

  try {
    const { serviceId, type, partnerId } = await request.json();

    if (!serviceId || !type || !partnerId) {
      return NextResponse.json({ error: "Missing override parameters." }, { status: 400 });
    }

    const db = getDb();
    const collectionMap: Record<string, string> = {
        ride: 'rides',
        food: 'food_orders',
        parcel: 'parcels'
    };

    const serviceRef = db.collection(collectionMap[type]).doc(serviceId);
    const partnerCollection = type === 'ride' ? 'drivers' : 'agents';
    const partnerRef = db.collection(partnerCollection).doc(partnerId);

    await db.runTransaction(async (tx) => {
        const sSnap = await tx.get(serviceRef);
        const pSnap = await tx.get(partnerRef);

        if (!sSnap.exists || !pSnap.exists) throw new Error("Manifest or Partner node invalid.");

        // STRICT CHECK: Ensure partner is not busy
        if (pSnap.data()?.availability !== 'available') {
            throw new Error("Partner is currently busy with another mission.");
        }

        const idField = type === 'ride' ? 'driverId' : 'agentId';
        const nextStatus = type === 'ride' ? 'matched' : (type === 'parcel' ? 'assigned' : 'out_for_delivery');

        tx.update(serviceRef, {
            [idField]: partnerId,
            status: nextStatus,
            adminOverride: true,
            updatedAt: FieldValue.serverTimestamp()
        });

        tx.update(partnerRef, {
            availability: 'busy',
            currentJobId: serviceId,
            updatedAt: FieldValue.serverTimestamp()
        });
    });

    // Unified notify: customer + assigned partner. Fire-and-forget.
    import('@/lib/notify/order-workflow').then((m) =>
      m.emitOrderEvent({
        collection: collectionMap[type] as 'rides' | 'food_orders' | 'parcels',
        docId: serviceId,
        event: 'order.assigned',
      }).catch(() => {}),
    ).catch(() => {});

    return NextResponse.json({ success: true, message: "Administrative override successful." });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
