import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { FOOD_API_URL, proxyToService } from '@/lib/api-config';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  const body = await request.json();
  const { userId, vendorId, items, totalAmount, deliveryFee, deliveryAddress } = body;

  if (!userId || !vendorId) {
    return NextResponse.json({ error: "Missing identity parameters." }, { status: 400 });
  }

  // 1. Try Railway food microservice
  const upstream = await proxyToService(
    `${FOOD_API_URL}/services/food/create`,
    'POST',
    authHeader,
    body
  );

  if (upstream) {
    if (upstream.ok) {
      const data = await upstream.json();
      console.log('[Food/Create] Handled by Railway microservice');
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  // 2. Fallback: internal Firebase Admin SDK
  console.log('[Food/Create] Railway unavailable — using Firebase fallback');
  const db = getDb();

  try {
    const orderRef = db.collection('food_orders').doc();
    const orderData = {
      id: orderRef.id,
      userId,
      vendorId,
      items: items || [],
      totalAmount: totalAmount || 0,
      deliveryFee: deliveryFee || 0,
      deliveryAddress: deliveryAddress || '',
      status: 'pending',
      paymentStatus: 'pending',
      orderDate: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    };

    await orderRef.set(orderData);
    return NextResponse.json({ success: true, orderId: orderRef.id });

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
