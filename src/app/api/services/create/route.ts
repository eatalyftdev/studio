
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyToken } from '@/lib/api-auth';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Standardized Mission Creation Node.
 * Initializes 'ride', 'food', or 'parcel' manifests.
 */
export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  try {
    const { type, pickupLocation, dropoffLocation, pickupCoords, dropoffCoords, items, totalAmount, price } = await request.json();

    if (!type) {
      return NextResponse.json({ error: 'MISSING_TYPE', message: 'type is required.' }, { status: 400 });
    }

    const db = getDb();
    let collectionName = '';
    let status = 'pending';
    let data: any = {
        userId,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    };

    switch (type) {
        case 'ride':
            collectionName = 'rides';
            status = 'searching';
            data = {
                ...data,
                pickupAddress: pickupLocation,
                dropoffAddress: dropoffLocation,
                pickupCoords,
                dropoffCoords,
                fare: price || 0,
                status,
                paymentStatus: 'pending'
            };
            break;
        case 'food':
            collectionName = 'food_orders';
            status = 'pending'; // Initial vendor review state
            data = {
                ...data,
                vendorId: request.headers.get('x-vendor-id'),
                items: items || [],
                totalAmount: totalAmount || 0,
                status,
                orderDate: FieldValue.serverTimestamp()
            };
            break;
        case 'parcel':
            collectionName = 'parcels';
            status = 'requested';
            data = {
                ...data,
                pickupLocation,
                dropoffLocation,
                pickupCoords,
                dropoffCoords,
                price: price || 0,
                status,
                trackingId: `EAT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`
            };
            break;
        default:
            return NextResponse.json({ error: "Invalid mission vertical." }, { status: 400 });
    }

    const docRef = db.collection(collectionName).doc();
    await docRef.set({ id: docRef.id, ...data });

    // Unified notify: customer + dispatch roles (matrix). Fire-and-forget.
    if (type === 'ride' || type === 'food' || type === 'parcel') {
      runInBackground(async () => {
        const m = await import('@/lib/notify/order-workflow');
        await m.emitOrderEvent({
          collection: collectionName as 'rides' | 'food_orders' | 'parcels',
          docId: docRef.id,
          event: 'order.placed',
        });
      }, 'services/create:notify');
    }

    return NextResponse.json({ success: true, id: docRef.id, trackingId: data.trackingId });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
