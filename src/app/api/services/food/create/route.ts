import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { logger } from '@/lib/server-logger';
import { runInBackground } from '@/lib/background';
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
        await triggerFoodOrdered({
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
        });
      }

      // WhatsApp — customer order confirmed
      if (u.phone || u.phoneNumber) {
        await notifyFoodOrderConfirmed({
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
        });
      }

      // WhatsApp — vendor new order alert
      if (v.phone || v.phoneNumber) {
        await notifyVendorNewOrder({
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
        });
      }
    } catch (err) {
      logger.warn('[Food/Create] Notification trigger failed', { extra: { error: (err as Error).message } });
    }
  }

  // Keep backward-compatible alias used below
  const fireFoodEmail = fireFoodNotifications;

  // Monolith: food orders execute in-app (no external microservice).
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
    runInBackground(() => fireFoodEmail(orderRef.id), 'food/create:notifications');
    runInBackground(async () => {
      const u = await fetchUserForNotification(userId);
      if (u) await notifyUser(u, ['whatsapp', 'fcm', 'email'], NotificationEvent.ORDER_CONFIRMED, {
        orderId: orderRef.id,
        total: Number(totalAmount || 0) + Number(deliveryFee || 0),
        eta: '30–45 min',
      });
      // Unified notify: customer + dispatch roles (matrix).
      const m = await import('@/lib/notify/order-workflow');
      await m.emitOrderEvent({ collection: 'food_orders', docId: orderRef.id, event: 'order.placed' });
    }, 'food/create:notify');

    return NextResponse.json({ success: true, orderId: orderRef.id });
  } catch (error) {
    logger.error('[Food/Create] Order creation failed', { route: '/api/services/food/create', userId, extra: { error: (error as Error).message } });
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
