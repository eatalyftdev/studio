import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Food Mission Creation Node.
 * Initializes culinary orders in a 'pending' state for vendor review.
 */
export async function POST(request: NextRequest) {
  try {
    const { userId, vendorId, items, totalAmount } = await request.json();

    if (!userId || !vendorId) {
      return NextResponse.json({ error: "Missing identity parameters." }, { status: 400 });
    }

    const db = getDb();
    const orderRef = db.collection('food_orders').doc();
    
    const orderData = {
        id: orderRef.id,
        userId,
        vendorId,
        items: items || [],
        totalAmount: totalAmount || 0,
        status: 'pending',
        paymentStatus: 'pending',
        orderDate: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
    };

    await orderRef.set(orderData);

    return NextResponse.json({ success: true, orderId: orderRef.id });

  } catch (error: any) {
    console.error("[Food API] Create Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
