'use server';
/**
 * MeSomb Production Payment Flow & Refund Protocol:
 * Restricted to privileged operations using Admin SDK.
 * All DB operations here bypass client rules.
 */

import { getDb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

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
  taxAmount = 0
}: {
  userId: string;
  amount: number;
  serviceType: string;
  missionMetadata: { type: string; id: string };
  promoDetails?: { id: string; discount: number };
  taxAmount?: number;
}) {
  const db = getDb();
  if (!db) return { success: false, error: "Database node offline." };
  
  try {
    return await db.runTransaction(async (tx) => {
      const walletRef = db.collection('wallets').doc(userId);
      const userRef = db.collection('users').doc(userId);
      const transactionRef = db.collection('transactions').doc();
      const subTxRef = db.collection('users').doc(userId).collection('transactions').doc(transactionRef.id);

      const walletSnap = await tx.get(walletRef);
      const balance = walletSnap.exists ? (walletSnap.data()?.balance || 0) : 0;

      if (balance < amount) {
        throw new Error("INSUFFICIENT_FUNDS: Wallet node has insufficient credits.");
      }

      // 1. Deduct Balance & Increment Points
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

      // 2. Handle Promo Usage if applicable
      if (promoDetails?.id) {
          const promoRef = db.collection('promo_codes').doc(promoDetails.id);
          const promoSnap = await tx.get(promoRef);
          const promoData = promoSnap.data();
          
          const usageRef = db.collection('promo_usage').doc(`${promoDetails.id}_${userId}`);
          
          tx.update(promoRef, { usedCount: FieldValue.increment(1) });
          tx.set(usageRef, {
              promoId: promoDetails.id,
              userId,
              usedCount: FieldValue.increment(1),
              lastUsedAt: Timestamp.now()
          }, { merge: true });

          // INFLUENCER REWARD PROTOCOL (65% Influencer / 35% Admin of applied discount)
          if (promoData?.creatorId && promoData.creatorId !== 'none') {
              const influencerId = promoData.creatorId;
              const discountAmount = promoDetails.discount;
              
              const adminCommission = Math.round(discountAmount * 0.35);
              const influencerYield = discountAmount - adminCommission;

              const influencerRef = db.collection('influencers').doc(influencerId);
              const influencerWalletRef = db.collection('wallets').doc(influencerId);
              const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

              // Update Influencer Node
              tx.set(influencerRef, {
                  revenue: FieldValue.increment(influencerYield),
                  balance: FieldValue.increment(influencerYield),
                  lastActivity: Timestamp.now()
              }, { merge: true });
              tx.set(influencerWalletRef, { balance: FieldValue.increment(influencerYield), updatedAt: Timestamp.now() }, { merge: true });

              // Update Admin Node
              tx.set(adminWalletRef, { balance: FieldValue.increment(adminCommission), updatedAt: Timestamp.now() }, { merge: true });

              // Record Ledger for Split
              const rewardTxRef = db.collection('transactions').doc();
              tx.set(rewardTxRef, {
                  id: rewardTxRef.id,
                  type: 'promo_reward_split',
                  influencerId,
                  discountAmount,
                  influencerYield,
                  adminCommission,
                  promoId: promoDetails.id,
                  timestamp: Timestamp.now(),
                  status: 'completed'
              });
          }
      }

      // 3. Record Ledger Entry with Tax context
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

      // 4. Activate Mission Node
      const { type, id } = missionMetadata;
      
      const collectionMap: Record<string, string> = {
          'Ride': 'rides',
          'Parcel': 'parcels',
          'Food': 'food_orders',
          'Bus': 'bus',
          'Handyman': 'handyman_jobs',
          'Nanny': 'nanny_jobs'
      };

      const statusMap: Record<string, string> = {
          'Ride': 'searching',
          'Parcel': 'requested',
          'Food': 'pending',
          'Bus': 'booked',
          'Handyman': 'requested',
          'Nanny': 'requested'
      };

      const collectionName = collectionMap[type] || 'missions';
      const missionRef = db.collection(collectionName).doc(id);

      tx.set(missionRef, { 
        status: statusMap[type] || 'active',
        paymentStatus: 'paid',
        updatedAt: Timestamp.now(),
        promoId: promoDetails?.id || null,
        discount: promoDetails?.discount || 0,
        taxAmount: taxAmount
      }, { merge: true });

      return { success: true };
    });
  } catch (error: any) {
    console.error("Wallet Payment Protocol Failure:", error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Executes a terminal cancellation and atomically refunds the user's wallet.
 * This is restricted to Admin SDK to ensure financial integrity.
 */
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
      if (!missionSnap.exists) throw new Error("Mission node not found in cluster.");
      
      const missionData = missionSnap.data()!;
      if (missionData.status === 'cancelled') return { success: true, message: "Mission already terminated." };

      // 1. Unassign Agent if assigned
      const agentId = missionData.agentId || missionData.driverId;
      if (agentId) {
          const agentCollection = missionType === 'Ride' ? 'drivers' : 'agents';
          const agentRef = db.collection(agentCollection).doc(agentId);
          tx.update(agentRef, {
              availability: 'available',
              currentJobId: null,
              updatedAt: Timestamp.now()
          });
      }

      // 2. Update Mission State
      tx.update(missionRef, { 
        status: 'cancelled', 
        agentId: null,
        driverId: null,
        cancelledAt: Timestamp.now(),
        cancellationReason: reason
      });

      // 3. Settle Refund if paid
      if (missionData.paymentStatus === 'paid') {
        const amount = Number(missionData.fare || missionData.price || missionData.totalAmount || 0);
        const userId = missionData.userId;

        if (amount > 0 && userId) {
          const walletRef = db.collection('wallets').doc(userId);
          const userRef = db.collection('users').doc(userId);
          const transactionRef = db.collection('transactions').doc();
          const subTxRef = db.collection('users').doc(userId).collection('transactions').doc(transactionRef.id);

          tx.set(walletRef, { 
            balance: FieldValue.increment(amount),
            updatedAt: Timestamp.now() 
          }, { merge: true });

          tx.set(userRef, { 
            'wallet.balance': FieldValue.increment(amount) 
          }, { merge: true });

          const refundTx = {
            id: transactionRef.id,
            userId,
            amount,
            type: 'credit',
            status: 'completed',
            details: `Refunded: ${missionType}`,
            serviceType: 'Refund',
            method: 'admin_reversal',
            transactionDate: Timestamp.now(),
            metadata: { missionId, reason }
          };

          tx.set(transactionRef, refundTx);
          tx.set(subTxRef, refundTx);
        }
      }

      return { success: true };
    });
  } catch (error: any) {
    console.error("Cancellation Protocol Failure:", error.message);
    return { success: false, error: error.message };
  }
}
