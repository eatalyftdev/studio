import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { FOOD_API_URL, proxyToService } from '@/lib/api-config';
import { logger } from '@/lib/server-logger';
import { verifyToken } from '@/lib/api-auth';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { notifyFoodOrderConfirmed } from '@/lib/whatsapp/triggers/foodOrder';
import { notifyVendorNewOrder } from '@/lib/whatsapp/triggers/vendor';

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

  // Helper: fetch user + vendor data, then fire email + WhatsApp notifications
  async function fireFoodNotifications(orderId: string) {
    try {
      const db2 = getDb();
      if (!db2) return;
      const [userSnap, vendorSnap] = await Promise.all([
        db2.collection('users').doc(userId).get(),
        db2.collection('vendors').doc(vendorId).get(),
      ]);
      const u = userSnap.data() || {};
      const v = vendorSnap.data() || {};
      const userName = `${u.firstName || 'Customer'} ${u.lastName || ''}`.trim();
      const restaurantName = v.businessName || v.name || 'Restaurant';
      const orderTotal = Number(totalAmount || 0) + Number(deliveryFee || 0);
      const mappedItems = Array.isArray(items) && items.length
        ? items.map((it: any) => ({
            name: it.name || it.title || 'Item',
            qty: Number(it.qty ?? it.quantity ?? 1),
            price: Number(it.price ?? 0),
          }))
        : [];

      // Email
      if (u.email) {
        const { triggerFoodOrdered } = await import('@/lib/mail/triggers');
        triggerFoodOrdered({
          recipientEmail: u.email,
          status: 'paid',
          userName,
          bookingId: orderId,
          restaurantName,
          orderItems: mappedItems.length ? mappedItems : 'See order details',
          deliveryAddress: deliveryAddress || 'Address on file',
          estimatedDeliveryTime: '30–45 min',
          totalAmount: orderTotal,
          paymentMethod: body.paymentMethod === 'wallet' ? 'EataPay (Wallet)' : (body.paymentMethod || 'Mobile Money'),
          trackingUrl: `${process.env.NEXT_PUBLIC_APP_URL || ''}/orders/${orderId}`,
        }).catch(() => {});
      }

      // WhatsApp — customer order confirmed
      if (u.phone || u.phoneNumber) {
        notifyFoodOrderConfirmed({
          id: orderId,
          customer: { name: userName, phone: u.phone || u.phoneNumber || '' },
          restaurant: { name: restaurantName },
          items: mappedItems.length
            ? mappedItems.map(it => ({ qty: it.qty, name: it.name }))
            : [{ qty: 1, name: 'Order items' }],
          currency: 'XAF',
          total: orderTotal,
          estimatedMinutes: 35,
          deliveryAddress: deliveryAddress || '',
        }).catch(() => {});
      }

      // WhatsApp — vendor new order alert
      if (v.phone || v.phoneNumber) {
        notifyVendorNewOrder({
          id: orderId,
          vendor: { name: restaurantName, phone: v.phone || v.phoneNumber || '' },
          customer: { name: userName },
          items: mappedItems.length
            ? mappedItems.map(it => ({ qty: it.qty, name: it.name }))
            : [{ qty: 1, name: 'Order items' }],
          total: orderTotal,
          currency: 'XAF',
          deliveryType: deliveryAddress ? 'delivery' : 'pickup',
          scheduledTime: 'ASAP',
        }).catch(() => {});
      }
    } catch (err) {
      logger.warn('[Food/Create] Notification trigger failed', { extra: { error: (err as Error).message } });
    }
  }

  // Keep backward-compatible alias used below
  const fireFoodEmail = fireFoodNotifications;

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
    // Unified notify: customer + dispatch roles (matrix). Fire-and-forget.
    import('@/lib/notify/order-workflow').then((m) =>
      m.emitOrderEvent({ collection: 'food_orders', docId: orderRef.id, event: 'order.placed' }).catch(() => {}),
    ).catch(() => {});

    return NextResponse.json({ success: true, orderId: orderRef.id });
  } catch (error) {
    logger.error('[Food/Create] Order creation failed', { route: '/api/services/food/create', userId, extra: { error: (error as Error).message } });
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
