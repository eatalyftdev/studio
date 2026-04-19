'use server';
/**
 * MeSomb Production Payment Flow & Refund Protocol:
 * Restricted to privileged operations using Admin SDK.
 * All DB operations here bypass client rules.
 */

import { getDb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';

const ADMIN_UID = process.env.ADMIN_UID || '';

/**
 * Atomic Wallet Payment Node.
 * Deducts funds from user wallet and activates mission server-side.
 * Bypasses client rules to ensure financial integrity.
 */
export async function processWalletPayment({
  userId,
  amount,
  serviceType,
  missionMetadata,
  promoDetails,
  taxAmount = 0,
  agencyId,
  busData,
}: {
  userId: string;
  amount: number;
  serviceType: string;
  missionMetadata: { type: string; id: string };
  promoDetails?: { id: string; discount: number };
  taxAmount?: number;
  agencyId?: string;
  busData?: { tripId: string; fareAmount: number; stationId?: string; stationName?: string };
}) {
  const db = getDb();
  if (!db) return { success: false, error: "Database node offline." };
  
  try {
    return await db.runTransaction(async (tx) => {
      const walletRef = db.collection('wallets').doc(userId);
      const userRef = db.collection('users').doc(userId);
      const promoRef = promoDetails?.id ? db.collection('promo_codes').doc(promoDetails.id) : null;
      const transactionRef = db.collection('transactions').doc();
      const subTxRef = db.collection('users').doc(userId).collection('transactions').doc(transactionRef.id);

      // --- 1. ATOMIC READS (Must happen before any writes) ---
      const [walletSnap, promoSnap] = await Promise.all([
          tx.get(walletRef),
          promoRef ? tx.get(promoRef) : Promise.resolve(null)
      ]);

      const balance = walletSnap.exists ? (walletSnap.data()?.balance || 0) : 0;
      if (balance < amount) {
        throw new Error("INSUFFICIENT_FUNDS: Wallet node has insufficient credits.");
      }

      const promoData = promoSnap?.exists ? promoSnap.data() : null;

      // --- 2. ATOMIC WRITES ---
      
      // A. Deduct Balance & Increment Points
      const pointsEarned = Math.floor(amount * 0.1);
      tx.update(walletRef, { 
        balance: FieldValue.increment(-amount), 
        points: FieldValue.increment(pointsEarned),
        updatedAt: Timestamp.now() 
      });

      tx.update(userRef, {
        'wallet.balance': FieldValue.increment(-amount),
        'wallet.points': FieldValue.increment(pointsEarned)
      });

      // B. Handle Promo Logic (65/35 Split)
      if (promoRef && promoData) {
          tx.update(promoRef, { usedCount: FieldValue.increment(1) });
          const usageRef = db.collection('promo_usage').doc(`${promoDetails!.id}_${userId}`);
          tx.set(usageRef, {
              promoId: promoDetails!.id,
              userId,
              usedCount: FieldValue.increment(1),
              lastUsedAt: Timestamp.now()
          }, { merge: true });

          if (promoData.creatorId && promoData.creatorId !== 'none') {
              const influencerId = promoData.creatorId;
              const discountAmount = promoDetails!.discount;
              const adminCommission = Math.round(discountAmount * 0.35);
              const influencerYield = discountAmount - adminCommission;

              const influencerRef = db.collection('influencers').doc(influencerId);
              const influencerWalletRef = db.collection('wallets').doc(influencerId);
              const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

              tx.set(influencerRef, {
                  revenue: FieldValue.increment(influencerYield),
                  balance: FieldValue.increment(influencerYield),
                  lastActivity: Timestamp.now()
              }, { merge: true });
              tx.set(influencerWalletRef, { balance: FieldValue.increment(influencerYield), updatedAt: Timestamp.now() }, { merge: true });
              tx.set(adminWalletRef, { balance: FieldValue.increment(adminCommission), updatedAt: Timestamp.now() }, { merge: true });

              const rewardTxRef = db.collection('transactions').doc();
              tx.set(rewardTxRef, {
                  id: rewardTxRef.id,
                  type: 'promo_reward_split',
                  influencerId,
                  discountAmount,
                  influencerYield,
                  adminCommission,
                  promoId: promoDetails!.id,
                  timestamp: Timestamp.now(),
                  status: 'completed'
              });
          }
      }

      // C. Record Ledger
      const txData = {
        id: transactionRef.id,
        userId,
        amount,
        type: 'payment',
        status: 'completed',
        method: 'wallet',
        serviceType,
        details: `${serviceType} Settlement`,
        transactionDate: Timestamp.now(),
        missionId: missionMetadata.id,
        loyaltyEarned: pointsEarned,
        promoId: promoDetails?.id || null,
        discountApplied: promoDetails?.discount || 0,
        taxApplied: taxAmount
      };
      tx.set(transactionRef, txData);
      tx.set(subTxRef, txData);

      // D. Activate Mission
      const collectionMap: Record<string, string> = {
          'Ride': 'rides', 'Parcel': 'parcels', 'Food': 'food_orders',
          'Bus': 'bus', 'Handyman': 'handyman_jobs', 'Nanny': 'nanny_jobs'
      };
      const statusMap: Record<string, string> = {
          'Ride': 'searching', 'Parcel': 'requested', 'Food': 'pending',
          'Bus': 'booked', 'Handyman': 'requested', 'Nanny': 'requested'
      };

      const missionRef = db.collection(collectionMap[missionMetadata.type] || 'missions').doc(missionMetadata.id);
      tx.set(missionRef, { 
        status: statusMap[missionMetadata.type] || 'active',
        paymentStatus: 'paid',
        updatedAt: Timestamp.now(),
        promoId: promoDetails?.id || null,
        discount: promoDetails?.discount || 0,
        taxAmount: taxAmount
      }, { merge: true });

      // E. Credit Agency Wallet for Bus Bookings
      if (serviceType === 'Bus' && agencyId && busData) {
        const fareAmount = busData.fareAmount;
        const agencyWalletRef = db.collection('wallets').doc(agencyId);
        const agencyUserRef = db.collection('users').doc(agencyId);
        const agencyTxRef = db.collection('users').doc(agencyId).collection('transactions').doc();

        tx.set(agencyWalletRef, {
          balance: FieldValue.increment(fareAmount),
          updatedAt: Timestamp.now(),
        }, { merge: true });

        tx.set(agencyUserRef, {
          'wallet.balance': FieldValue.increment(fareAmount),
        }, { merge: true });

        tx.set(agencyTxRef, {
          id: agencyTxRef.id,
          agencyId,
          userId: agencyId,
          type: 'credit',
          status: 'completed',
          serviceType: 'Bus',
          details: `Ticket Sale — ${busData.stationName || 'Station'}`,
          amount: fareAmount,
          transactionDate: Timestamp.now(),
          method: 'ticket_sale',
          tripId: busData.tripId,
          stationId: busData.stationId || null,
          stationName: busData.stationName || null,
          passengerId: userId,
          busTicketId: missionMetadata.id,
        });
      }

      return { success: true };
    });
  } catch (error) {
    console.error("Wallet Payment Protocol Failure:", (error as Error).message);
    return { success: false, error: (error as Error).message };
  }
}

export async function cancelMissionAndRefund({
  missionId,
  missionType,
  reason = 'Administrative/User Cancellation'
}: {
  missionId: string;
  missionType: 'Ride' | 'Parcel' | 'Food';
  reason?: string;
}) {
  const db = getDb();
  if (!db) return { success: false, error: "Database node offline." };
  const collectionName = missionType === 'Ride' ? 'rides' : (missionType === 'Parcel' ? 'parcels' : 'food_orders');
  const missionRef = db.collection(collectionName).doc(missionId);

  try {
    return await db.runTransaction(async (tx) => {
      const missionSnap = await tx.get(missionRef);
      if (!missionSnap.exists) throw new Error("Mission node not found.");
      
      const missionData = missionSnap.data()!;
      if (missionData.status === 'cancelled') return { success: true, message: "Already terminated." };

      // WRITES
      const agentId = missionData.agentId || missionData.driverId;
      if (agentId) {
          const agentRef = db.collection(missionType === 'Ride' ? 'drivers' : 'agents').doc(agentId);
          tx.update(agentRef, { availability: 'available', currentJobId: null, updatedAt: Timestamp.now() });
      }

      tx.update(missionRef, { status: 'cancelled', agentId: null, driverId: null, cancelledAt: Timestamp.now(), cancellationReason: reason });

      if (missionData.paymentStatus === 'paid') {
        const amount = Number(missionData.fare || missionData.price || missionData.totalAmount || 0);
        const userId = missionData.userId;
        if (amount > 0 && userId) {
          const walletRef = db.collection('wallets').doc(userId);
          const userRef = db.collection('users').doc(userId);
          const transactionRef = db.collection('transactions').doc();
          const subTxRef = db.collection('users').doc(userId).collection('transactions').doc(transactionRef.id);

          tx.set(walletRef, { balance: FieldValue.increment(amount), updatedAt: Timestamp.now() }, { merge: true });
          tx.set(userRef, { 'wallet.balance': FieldValue.increment(amount) }, { merge: true });

          const refundTx = { id: transactionRef.id, userId, amount, type: 'credit', status: 'completed', details: `Refunded: ${missionType}`, serviceType: 'Refund', method: 'admin_reversal', transactionDate: Timestamp.now(), metadata: { missionId, reason } };
          tx.set(transactionRef, refundTx);
          tx.set(subTxRef, refundTx);
        }
      }
      return { success: true };
    });
  } catch (error) {
    console.error("Cancellation Protocol Failure:", (error as Error).message);
    return { success: false, error: (error as Error).message };
  }
}
