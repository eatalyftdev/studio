/**
 * EataLyft PayCore — Fund Eligibility
 * Mechanic to distinguish withdrawable from non-withdrawable funds.
 * Per SPEC #17: refund credit, promotional credit, pending settlement
 * must not all automatically become withdrawable.
 */

import { getDb } from '@/ai/firebase';
import { logServerError } from '@/lib/error-logger';

export async function checkWithdrawableBalance(userId: string, requestedAmount: number) {
  const db = getDb();
  let totalWithdrawable = 0;
  let totalPromotional = 0;
  let totalRefund = 0;
  let totalPendingSettlement = 0;

  const ledgerSnap = await db.collection('wallet_ledger')
    .where('wallet_id', '==', userId)
    .where('transaction_type', '==', 'credit')
    .get();

  ledgerSnap.forEach(doc => {
    const data = doc.data();
    const metadata = data.metadata || {};
    const eligibility = metadata.eligibility || 'withdrawable';
    const amount = (data.amount_minor || 0) / 100;

    switch (eligibility) {
      case 'withdrawable': totalWithdrawable += amount; break;
      case 'promotional': totalPromotional += amount; break;
      case 'refund': totalRefund += amount; break;
      case 'pending_settlement': totalPendingSettlement += amount; break;
    }
  });

  const walletSnap = await db.collection('wallets').doc(userId).get();
  const wallet = walletSnap.data()!;
  const reservedBalance = wallet.reservedBalance || 0;
  const actualAvailable = Math.max(0, totalWithdrawable - reservedBalance);

  return {
    totalWithdrawable,
    totalPromotional,
    totalRefund,
    totalPendingSettlement,
    actualAvailable,
    requestedAmount,
    sufficient: actualAvailable >= requestedAmount,
    eligible: actualAvailable >= requestedAmount,
  };
}