
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Standardized Mission Creation Node.
 * Initializes 'ride', 'food', or 'parcel' manifests.
 */
export async function POST(request: NextRequest) {
  try {
    const { type, userId, pickupLocation, dropoffLocation, pickupCoords, dropoffCoords, items, totalAmount, price } = await request.json();

    if (!type || !userId) {
      return NextResponse.json({ error: "Missing required identity parameters." }, { status: 400 });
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

    return NextResponse.json({ success: true, id: docRef.id, trackingId: data.trackingId });

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
