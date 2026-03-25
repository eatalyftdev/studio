import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

/**
 * Universal Mission Finalization — Cross-Vertical Settlement Authority.
 * Implements Atomic Multi-Split ratios for all partners and influencers.
 * Writes categorized transaction records for ALL payment methods:
 *   - wallet:   customer debit + partner credit transactions
 *   - cash:     payment receipt + partner settlement transactions
 *   - momo:     mobile money receipt + partner settlement transactions
 */
export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();

  if (!db || !auth) {
    return NextResponse.json({ error: 'SYSTEM_OFFLINE' }, { status: 503 });
  }

  try {
    const authHeader = request.headers.get('Authorization');
    const token = authHeader?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

    const decodedToken = await auth.verifyIdToken(token).catch(() => null);
    if (!decodedToken) return NextResponse.json({ error: 'INVALID_TOKEN' }, { status: 401 });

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
      };
    });

    const finalResult = result as { success: boolean; error?: string; message?: string };
    if (finalResult.error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });
    return NextResponse.json(result);

  } catch (error) {
    console.error('[Settlement] Failure:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
