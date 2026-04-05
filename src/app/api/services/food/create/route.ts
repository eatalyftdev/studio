import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { FOOD_API_URL, proxyToService } from '@/lib/api-config';
import { logger } from '@/lib/server-logger';
import { verifyToken } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  const authHeader = request.headers.get('Authorization');
  const body = await request.json();
  const { vendorId, items, totalAmount, deliveryFee, deliveryAddress } = body;

  if (!vendorId) {
    return NextResponse.json({ error: 'MISSING_VENDOR', message: 'vendorId is required.' }, { status: 400 });
  }

  const upstream = await proxyToService(`${FOOD_API_URL}/services/food/create`, 'POST', authHeader, { ...body, userId });

  if (upstream) {
    if (upstream.ok) {
      const data = await upstream.json();
      logger.info('[Food/Create] Handled by food microservice', { route: '/api/services/food/create', userId });
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  logger.warn('[Food/Create] Food microservice unavailable — using Firebase fallback', { route: '/api/services/food/create', userId });
  const db = getDb();

  try {
    const orderRef = db.collection('food_orders').doc();
    await orderRef.set({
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
      updatedAt: FieldValue.serverTimestamp(),
    });
    logger.info('[Food/Create] Order created via Firebase fallback', { route: '/api/services/food/create', userId, extra: { orderId: orderRef.id } });
    return NextResponse.json({ success: true, orderId: orderRef.id });
  } catch (error) {
    logger.error('[Food/Create] Order creation failed', { route: '/api/services/food/create', userId, extra: { error: (error as Error).message } });
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
