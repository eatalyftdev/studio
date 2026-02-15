import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Parcel Mission Creation Node.
 * Initializes logistics manifest and generates tracking ID.
 */
export async function POST(request: NextRequest) {
  try {
    const { userId, pickupLocation, dropoffLocation, price, pickupCoords, dropoffCoords } = await request.json();

    if (!userId) {
      return NextResponse.json({ error: "Missing sender identity." }, { status: 400 });
    }

    const db = getDb();
    const parcelRef = db.collection('parcels').doc();
    const trackingId = `EAT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const parcelData = {
        id: parcelRef.id,
        trackingId,
        userId,
        pickupLocation,
        dropoffLocation,
        pickupCoords,
        dropoffCoords,
        price: price || 0,
        status: 'requested',
        paymentStatus: 'pending',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
    };

    await parcelRef.set(parcelData);

    return NextResponse.json({ success: true, parcelId: parcelRef.id, trackingId });

  } catch (error: any) {
    console.error("[Parcel API] Create Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
