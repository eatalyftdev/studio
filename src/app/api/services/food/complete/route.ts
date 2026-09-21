import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { FOOD_API_URL, proxyToService } from '@/lib/api-config';
import { verifyToken } from '@/lib/api-auth';
import { loadCommissionRates } from '@/lib/commission-loader';
import { calculateCommission } from '@/lib/commission-engine';
import { notifyUser, NotificationEvent, fetchUserForNotification } from '@/lib/notifications';
import { notifyFoodOrderDelivered } from '@/lib/whatsapp/triggers/foodOrder';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = process.env.ADMIN_UID || '';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

  const authHeader = request.headers.get('Authorization');
  const body = await request.json();
  const { orderId } = body;

  if (!orderId) return NextResponse.json({ error: 'MISSING_ORDER_ID', message: 'orderId is required.' }, { status: 400 });

  // 1. Try Railway food microservice
  const upstream = await proxyToService(
    `${FOOD_API_URL}/services/food/complete`,
    'POST',
    authHeader,
    body
  );

  if (upstream) {
    if (upstream.ok) {
      const data = await upstream.json();
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  // 2. Fallback: internal Firebase Admin SDK
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'Service temporarily unavailable.' }, { status: 503 });

  try {
    const orderRef = db.collection('food_orders').doc(orderId);

    const commissionRates = await loadCommissionRates();

    const result = await db.runTransaction(async (tx) => {
      const oSnap = await tx.get(orderRef);
      if (!oSnap.exists) throw new Error("Order not found.");
      const oData = oSnap.data()!;

      if (oData.status === 'delivered') return { success: true };

      const userWalletRef = db.collection('wallets').doc(oData.userId);
      const promoRef = oData.promoId ? db.collection('promo_codes').doc(oData.promoId) : null;

      const [walletSnap, promoSnap] = await Promise.all([
        tx.get(userWalletRef),
        promoRef ? tx.get(promoRef) : Promise.resolve(null)
      ]);

      const items = oData.items || [];
      const menuSubtotal = items.reduce((acc: number, item: any) => acc + (Number(item.price) * (item.quantity || 1)), 0);
      const deliveryFee = Number(oData.deliveryFee || 0);
      const totalAmount = Number(oData.totalAmount || 0);
      const discountValue = Number(oData.discountAmount || 0);

      if (oData.paymentStatus !== 'paid' && oData.paymentMethod === 'wallet') {
        const balance = walletSnap.data()?.balance || 0;
        if (balance < totalAmount) return { success: false, error: 'PAYMENT_REQUIRED' };
        tx.update(userWalletRef, { balance: FieldValue.increment(-totalAmount), updatedAt: FieldValue.serverTimestamp() });
        tx.update(db.collection('users').doc(oData.userId), { 'wallet.balance': FieldValue.increment(-totalAmount) });
      }

      if (oData.vendorId) {
        tx.set(db.collection('wallets').doc(oData.vendorId), { balance: FieldValue.increment(menuSubtotal), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      }

      if (oData.agentId) {
        const foodCommission = calculateCommission('food', deliveryFee, commissionRates.food);
        const agentYield     = foodCommission.partnerPayout;
        tx.set(db.collection('wallets').doc(oData.agentId), { balance: FieldValue.increment(agentYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        tx.update(db.collection('agents').doc(oData.agentId), { availability: 'available', currentJobId: null, updatedAt: FieldValue.serverTimestamp() });
        tx.update(orderRef, { deliveryCommission: foodCommission.commissionAmount, agentPayout: agentYield, commissionRate: foodCommission.percentage });
      }

      const promo = promoSnap?.data();
      if (promo?.creatorId && promo.creatorId !== 'none' && discountValue > 0) {
        const yieldAmt = Math.round(discountValue * 0.65);
        tx.set(db.collection('wallets').doc(promo.creatorId), { balance: FieldValue.increment(yieldAmt), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        tx.set(db.collection('wallets').doc(ADMIN_UID), { balance: FieldValue.increment(discountValue - yieldAmt), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      }

      tx.update(orderRef, { status: 'delivered', paymentStatus: 'paid', completedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      return {
        success: true,
        _userId: oData.userId,
        _vendorId: oData.vendorId || '',
        _deliveryAddress: oData.deliveryAddress || '',
        _totalAmount: Number(oData.totalAmount || 0),
      };
    });

    if ((result as { error?: string }).error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });

    const r = result as any;
    const deliveredUserId: string | undefined = r._userId;

    // Unified notify: inapp record (provider sends below cover whatsapp/fcm/email).
    import('@/lib/notify/order-workflow').then((m) =>
      m.emitOrderEvent({ collection: 'food_orders', docId: orderId, event: 'order.delivered', channels: ['inapp'] }).catch(() => {}),
    ).catch(() => {});

    if (deliveredUserId) {
      // FCM + legacy notification (non-blocking)
      fetchUserForNotification(deliveredUserId).then(u => {
        if (u) notifyUser(u, ['whatsapp', 'fcm', 'email'], NotificationEvent.ORDER_DELIVERED, { orderId }).catch(() => {});
      }).catch(() => {});

      // WhatsApp delivered — customer + admin (fire-and-forget)
      Promise.all([
        db.collection('users').doc(deliveredUserId).get(),
        r._vendorId ? db.collection('vendors').doc(r._vendorId).get() : Promise.resolve(null),
      ]).then(([userSnap, vendorSnap]) => {
        const u = userSnap.data() || {};
        const v = vendorSnap?.data() || {};
        const phone: string = u.phone || u.phoneNumber || '';
        if (!phone) return;
        notifyFoodOrderDelivered({
          id: orderId,
          customer: {
            name: `${u.firstName || 'Customer'} ${u.lastName || ''}`.trim(),
            phone,
          },
          restaurant: { name: v.businessName || v.name || 'Restaurant' },
          deliveryAddress: r._deliveryAddress || '',
          currency: 'XAF',
          total: r._totalAmount || 0,
        }).catch(() => {});
      }).catch(() => {});
    }

    return NextResponse.json({ success: (result as any).success });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
