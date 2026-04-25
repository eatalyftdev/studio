import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { FOOD_API_URL, proxyToService } from '@/lib/api-config';
import { logger } from '@/lib/server-logger';
import { verifyToken } from '@/lib/api-auth';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';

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

  // Helper: fetch user + vendor names/email for the confirmation email
  async function fireFoodEmail(orderId: string) {
    try {
      const db2 = getDb();
      if (!db2) return;
      const [userSnap, vendorSnap] = await Promise.all([
        db2.collection('users').doc(userId).get(),
        db2.collection('vendors').doc(vendorId).get(),
      ]);
      const u = userSnap.data() || {};
      if (!u.email) return;
      const v = vendorSnap.data() || {};
      const { triggerFoodOrdered } = await import('@/lib/mail/triggers');
      await triggerFoodOrdered({
        recipientEmail: u.email,
        status: 'paid',
        userName: `${u.firstName || 'Customer'} ${u.lastName || ''}`.trim(),
        bookingId: orderId,
        restaurantName: v.businessName || v.name || 'Restaurant',
        orderItems: Array.isArray(items) && items.length
          ? items.map((it: any) => ({
              name: it.name || it.title || 'Item',
              qty: Number(it.qty ?? it.quantity ?? 1),
              price: Number(it.price ?? 0),
            }))
          : 'See order details',
        deliveryAddress: deliveryAddress || 'Address on file',
        estimatedDeliveryTime: '30–45 min',
        totalAmount: Number(totalAmount || 0) + Number(deliveryFee || 0),
        paymentMethod: body.paymentMethod === 'wallet' ? 'EataPay (Wallet)' : (body.paymentMethod || 'Mobile Money'),
        trackingUrl: `${process.env.NEXT_PUBLIC_APP_URL || ''}/orders/${orderId}`,
      });
    } catch (err) {
      logger.warn('[Food/Create] Email trigger failed', { extra: { error: (err as Error).message } });
    }
  }

  const upstream = await proxyToService(`${FOOD_API_URL}/services/food/create`, 'POST', authHeader, { ...body, userId });

  if (upstream) {
    if (upstream.ok) {
      const data = await upstream.json();
      logger.info('[Food/Create] Handled by food microservice', { route: '/api/services/food/create', userId });
      const oid = data?.orderId || data?.id;
      if (oid) {
        fireFoodEmail(oid);
        fetchUserForNotification(userId).then(u => {
          if (u) notifyUser(u, ['whatsapp', 'fcm', 'email'], NotificationEvent.ORDER_CONFIRMED, {
            orderId: oid,
            total: Number(body.totalAmount || 0) + Number(body.deliveryFee || 0),
            eta: '30–45 min',
          }).catch(() => {});
        }).catch(() => {});
      }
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
    fireFoodEmail(orderRef.id);
    fetchUserForNotification(userId).then(u => {
      if (u) notifyUser(u, ['whatsapp', 'fcm', 'email'], NotificationEvent.ORDER_CONFIRMED, {
        orderId: orderRef.id,
        total: Number(totalAmount || 0) + Number(deliveryFee || 0),
        eta: '30–45 min',
      }).catch(() => {});
    }).catch(() => {});
    return NextResponse.json({ success: true, orderId: orderRef.id });
  } catch (error) {
    logger.error('[Food/Create] Order creation failed', { route: '/api/services/food/create', userId, extra: { error: (error as Error).message } });
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
