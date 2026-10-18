import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { getDb } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { verifyToken } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';
import { notifyFoodOrderDelivered } from '@/lib/whatsapp/triggers/foodOrder';
import { notifyParcelDelivered } from '@/lib/whatsapp/triggers/parcel';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = process.env.ADMIN_UID || '';

/**
 * Universal Mission Finalization — Cross-Vertical Settlement Authority.
 * Implements Atomic Multi-Split ratios for all partners and influencers.
 * Writes categorized transaction records for ALL payment methods:
 *   - wallet:   customer debit + partner credit transactions
 *   - cash:     payment receipt + partner settlement transactions
 *   - momo:     mobile money receipt + partner settlement transactions
 */
export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

  const db = getDb();
  if (!db) {
    return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'Service temporarily unavailable.' }, { status: 503 });
  }

  try {
    const { serviceId, type } = await request.json();
    if (!serviceId || !type) return NextResponse.json({ error: 'Missing parameters.' }, { status: 400 });

    const collectionMap: Record<string, string> = {
      food: 'food_orders',
      parcel: 'parcels',
      handyman: 'handyman_jobs',
      nanny: 'nanny_jobs',
      bus: 'bus',
      hotel: 'hotel_bookings',
    };

    const serviceRef = db.collection(collectionMap[type] || 'missions').doc(serviceId);

    const result = await db.runTransaction(async (tx: import('firebase-admin/firestore').Transaction) => {
      // ── 1. ATOMIC READS ──────────────────────────────────────────────
      const sSnap = await tx.get(serviceRef);
      if (!sSnap.exists) throw new Error('Service record not found.');
      const sData = sSnap.data()!;

      if (sData.status === 'delivered' || sData.status === 'completed') {
        return { success: true, message: 'Already settled.' };
      }

      const customerWalletRef = db.collection('wallets').doc(sData.userId);
      const promoRef = sData.promoId ? db.collection('promo_codes').doc(sData.promoId) : null;

      const [customerWalletSnap, promoSnap] = await Promise.all([
        tx.get(customerWalletRef),
        promoRef ? tx.get(promoRef) : Promise.resolve(null),
      ]);

      const totalFare = Number(sData.totalAmount || sData.price || sData.totalCost || sData.estimatedCost || 0);
      const discountAmount = Number(sData.discountAmount || sData.discount || 0);
      const paymentMethod: string = sData.paymentMethod || 'cash'; // wallet | cash | momo

      // ── 2. SPLIT CALCULATIONS ────────────────────────────────────────
      let mainPartnerYield = 0;
      let secondaryPartnerYield = 0;
      let mainPartnerRef: FirebaseFirestore.DocumentReference | null = null;
      let secondaryPartnerRef: FirebaseFirestore.DocumentReference | null = null;
      let mainPartnerId: string | null = null;
      let secondaryPartnerId: string | null = null;
      let mainPartnerRole = '';

      switch (type) {
        case 'food': {
          const items = sData.items || [];
          const menuSubtotal = items.reduce((acc: number, item: { price: number | string; quantity?: number }) => acc + (Number(item.price) * (item.quantity || 1)), 0);
          const deliveryFee = Number(sData.deliveryFee || 0);
          secondaryPartnerYield = menuSubtotal;
          mainPartnerYield = Math.floor(deliveryFee * 0.75);
          if (sData.agentId) { mainPartnerRef = db.collection('agents').doc(sData.agentId); mainPartnerId = sData.agentId; mainPartnerRole = 'agent'; }
          if (sData.vendorId) { secondaryPartnerRef = db.collection('wallets').doc(sData.vendorId); secondaryPartnerId = sData.vendorId; }
          break;
        }
        case 'parcel':
          mainPartnerYield = Math.floor(totalFare * 0.75);
          if (sData.agentId) { mainPartnerRef = db.collection('agents').doc(sData.agentId); mainPartnerId = sData.agentId; mainPartnerRole = 'agent'; }
          break;
        case 'handyman':
        case 'nanny': {
          mainPartnerYield = Math.floor(totalFare * 0.95);
          const proId = sData.handymanId || sData.nannyId;
          if (proId) {
            mainPartnerRef = db.collection(type === 'handyman' ? 'handymen' : 'nannies').doc(proId);
            mainPartnerId = proId;
            mainPartnerRole = type;
          }
          break;
        }
        case 'bus':
          mainPartnerYield = totalFare;
          if (sData.agencyId) { mainPartnerRef = db.collection('wallets').doc(sData.agencyId); mainPartnerId = sData.agencyId; mainPartnerRole = 'agency'; }
          break;
        case 'hotel':
          mainPartnerYield = totalFare;
          if (sData.hotelId) { mainPartnerRef = db.collection('wallets').doc(sData.hotelId); mainPartnerId = sData.hotelId; mainPartnerRole = 'hotel'; }
          break;
      }

      const platformCut = totalFare - mainPartnerYield - secondaryPartnerYield;

      // ── 3. ATOMIC WRITES ─────────────────────────────────────────────

      // A. Customer Wallet Deduction (wallet payments only)
      if (paymentMethod === 'wallet' && sData.paymentStatus !== 'paid') {
        const balance = customerWalletSnap.data()?.balance || 0;
        if (balance < totalFare) {
          return { success: false, error: 'PAYMENT_REQUIRED', outstanding: totalFare };
        }
        tx.update(customerWalletRef, {
          balance: FieldValue.increment(-totalFare),
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.update(db.collection('users').doc(sData.userId), {
          'wallet.balance': FieldValue.increment(-totalFare),
        });

        // Customer debit transaction
        const customerTxRef = db.collection('transactions').doc();
        tx.set(customerTxRef, {
          id: customerTxRef.id,
          userId: sData.userId,
          serviceType: type.toUpperCase(),
          serviceId,
          category: 'payment',
          type: 'debit',
          method: 'wallet',
          amount: totalFare,
          description: `Wallet payment for ${type} #${serviceId.substring(0, 8).toUpperCase()}`,
          status: 'completed',
          transactionDate: FieldValue.serverTimestamp(),
        });
      }

      // B. Cash / Momo payment receipt transaction
      if (paymentMethod === 'cash' || paymentMethod === 'momo') {
        const receiptTxRef = db.collection('transactions').doc();
        tx.set(receiptTxRef, {
          id: receiptTxRef.id,
          userId: sData.userId,
          serviceType: type.toUpperCase(),
          serviceId,
          category: 'payment',
          type: 'credit',
          method: paymentMethod,
          amount: totalFare,
          description: `${paymentMethod === 'momo' ? 'Mobile money' : 'Cash'} payment for ${type} #${serviceId.substring(0, 8).toUpperCase()}`,
          status: 'completed',
          transactionDate: FieldValue.serverTimestamp(),
        });
      }

      // C. Influencer reward (65% of discount value)
      const promo = promoSnap?.data();
      if (promo?.creatorId && promo.creatorId !== 'none' && discountAmount > 0) {
        const influencerId = promo.creatorId;
        const adminCommission = Math.round(discountAmount * 0.35);
        const influencerYield = discountAmount - adminCommission;

        const influencerRef = db.collection('influencers').doc(influencerId);
        const influencerWalletRef = db.collection('wallets').doc(influencerId);
        const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

        tx.update(influencerRef, {
          revenue: FieldValue.increment(influencerYield),
          balance: FieldValue.increment(influencerYield),
          promoCodesUsed: FieldValue.increment(1),
          lastActivity: FieldValue.serverTimestamp(),
        });
        tx.set(influencerWalletRef, { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        tx.set(adminWalletRef, { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() }, { merge: true });

        // Influencer commission transaction
        const promoTxRef = db.collection('transactions').doc();
        tx.set(promoTxRef, {
          id: promoTxRef.id,
          userId: sData.userId,
          influencerId,
          serviceType: type.toUpperCase(),
          serviceId,
          promoId: sData.promoId,
          category: 'promo_reward',
          type: 'credit',
          method: 'internal',
          amount: influencerYield,
          discountAmount,
          description: `Promo commission (65%) for code ${sData.promoId} — influencer payout`,
          status: 'completed',
          transactionDate: FieldValue.serverTimestamp(),
        });
      }

      // D. Credit main partner wallet + write settlement transaction
      if (mainPartnerRef && mainPartnerId) {
        const partnerWalletRef = db.collection('wallets').doc(mainPartnerRef.id);
        tx.set(partnerWalletRef, { balance: FieldValue.increment(mainPartnerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        tx.update(mainPartnerRef, {
          availability: 'available',
          currentJobId: null,
          jobsCompleted: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp(),
        });

        // Partner settlement transaction
        const partnerTxRef = db.collection('transactions').doc();
        tx.set(partnerTxRef, {
          id: partnerTxRef.id,
          partnerId: mainPartnerId,
          partnerRole: mainPartnerRole,
          userId: sData.userId,
          serviceType: type.toUpperCase(),
          serviceId,
          category: 'settlement',
          type: 'credit',
          method: 'internal',
          amount: mainPartnerYield,
          description: `Settlement (${mainPartnerRole}) for ${type} #${serviceId.substring(0, 8).toUpperCase()} via ${paymentMethod}`,
          paymentMethod,
          status: 'completed',
          transactionDate: FieldValue.serverTimestamp(),
        });
      }

      // E. Credit secondary partner (vendor — food orders)
      if (secondaryPartnerRef && secondaryPartnerId) {
        tx.set(secondaryPartnerRef, { balance: FieldValue.increment(secondaryPartnerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });

        const vendorTxRef = db.collection('transactions').doc();
        tx.set(vendorTxRef, {
          id: vendorTxRef.id,
          partnerId: secondaryPartnerId,
          partnerRole: 'vendor',
          userId: sData.userId,
          serviceType: type.toUpperCase(),
          serviceId,
          category: 'settlement',
          type: 'credit',
          method: 'internal',
          amount: secondaryPartnerYield,
          description: `Vendor settlement (100% menu price) for food order #${serviceId.substring(0, 8).toUpperCase()} via ${paymentMethod}`,
          paymentMethod,
          status: 'completed',
          transactionDate: FieldValue.serverTimestamp(),
        });
      }

      // F. Platform fee transaction (transparency)
      if (platformCut > 0) {
        const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);
        tx.set(adminWalletRef, { balance: FieldValue.increment(platformCut), updatedAt: FieldValue.serverTimestamp() }, { merge: true });

        const platformTxRef = db.collection('transactions').doc();
        tx.set(platformTxRef, {
          id: platformTxRef.id,
          serviceType: type.toUpperCase(),
          serviceId,
          userId: sData.userId,
          category: 'platform_fee',
          type: 'credit',
          method: 'internal',
          amount: platformCut,
          description: `Platform fee for ${type} #${serviceId.substring(0, 8).toUpperCase()}`,
          paymentMethod,
          status: 'completed',
          transactionDate: FieldValue.serverTimestamp(),
        });
      }

      // G. Finalize service record
      tx.update(serviceRef, {
        status: type === 'food' || type === 'parcel' ? 'delivered' : 'completed',
        completedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        paymentStatus: 'paid',
      });

      return {
        success: true,
        totalFare,
        mainPartnerYield,
        secondaryPartnerYield,
        platformCut,
        paymentMethod,
        _userId: sData.userId || '',
        _type: type,
        _vendorId: sData.vendorId || '',
        _trackingId: sData.trackingId || serviceId,
        _deliveryAddress: sData.deliveryAddress || sData.dropoffLocation || '',
        _recipientName: sData.receiverName || sData.recipientName || 'Recipient',
        _recipientPhone: sData.receiverPhone || sData.recipientPhone || '',
      };
    });

    const finalResult = result as { success: boolean; error?: string; message?: string };
    if (finalResult.error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });

    // Unified notify (food/parcel): inapp record + fan-out. Channels forced to
    // inapp — legacy WhatsApp/FCM below already covers provider sends.
    if ((type === 'food' || type === 'parcel') && finalResult.success) {
      runInBackground(async () => {
        const m = await import('@/lib/notify/order-workflow');
        await m.emitOrderEvent({
          collection: type === 'food' ? 'food_orders' : 'parcels',
          docId: serviceId,
          event: 'order.delivered',
          channels: ['inapp'],
        });
      }, 'services/complete:notify');
    }

    // WhatsApp delivery notifications — food and parcel only (fire-and-forget)
    const r = result as any;
    if (r._userId && (r._type === 'food' || r._type === 'parcel')) {
      runInBackground(async () => {
        const userSnap = await db.collection('users').doc(r._userId).get();
        const u = userSnap.data() || {};
        const phone: string = u.phone || u.phoneNumber || '';
        if (!phone) return;
        const customerName = `${u.firstName || 'Customer'} ${u.lastName || ''}`.trim();

        if (r._type === 'food') {
          const vendorSnap = r._vendorId
            ? await db.collection('vendors').doc(r._vendorId).get().catch(() => null)
            : null;
          const v = vendorSnap?.data() || {};
          await notifyFoodOrderDelivered({
            id: serviceId,
            customer: { name: customerName, phone },
            restaurant: { name: v.businessName || v.name || 'Restaurant' },
            deliveryAddress: r._deliveryAddress || '',
            currency: 'XAF',
            total: r.totalFare || 0,
          });
        }

        if (r._type === 'parcel') {
          await notifyParcelDelivered({
            id: serviceId,
            trackingId: r._trackingId || serviceId,
            sender: { name: customerName, phone },
            recipient: { name: r._recipientName || 'Recipient', phone: r._recipientPhone || '' },
            deliveryAddress: r._deliveryAddress || '',
            currency: 'XAF',
          });
        }
      }, 'services/complete:delivered-whatsapp');
    }

    return NextResponse.json(result);

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
