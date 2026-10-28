/**
 * EataLyft PayCore — Role-Based Earnings
 * Ensures all role earnings flow through PayCore wallet.
 * Per SPEC #16: Same implementation for all roles - customer, vendor, agency,
 *   handyman, nanny, merchant, partner.
 * Do not create separate payout implementations.
 */

import { getDb } from '@/ai/firebase';
import { logServerError } from '@/lib/error-logger';
import { recordLedgerTransaction } from '@/lib/payments/ledger';
import { FieldValue } from 'firebase-admin/firestore';

/**
 * Record earnings from a completed booking/service into the user's PayCore wallet.
 * This is the canonical entry point for all role earnings.
 * 
 * @param userId - The user's ID (Firestore doc id or Supabase profile id)
 * @param role - The user's role (customer, vendor, agency, handyman, nanny, merchant, partner)
 * @param amount - The earnings amount in minor units (e.g., XAF * 100)
 * @param reference - The booking/reference ID that generated the earnings
 * @param service - The type of service (e.g., 'booking', 'delivery', 'task', 'sale')
 * @param metadata - Additional metadata (booking ID, customer ID, etc.)
 * @returns The created ledger transaction
 */
export async function recordRoleEarnings(
  userId: string,
  role: string,
  amount: number,
  reference: string,
  service: string,
  metadata?: Record<string, unknown>
) {
  const db = getDb();
  const transactionId = `earnings-${userId}-${Date.now()}`;

  // 1. Record ledger transaction as a credit
  const ledgerTransaction = await recordLedgerTransaction({
    walletId: userId,
    transaction_type: 'credit',
    amount_minor: amount,
    before_balance_minor: 0, // Will be calculated from ledger
    after_balance_minor: 0, // Will be calculated from ledger
    currency: 'XAF',
    reference: reference,
    paymentIntentId: transactionId,
    metadata: {
      role,
      service,
      earningsType: 'role_earnings',
      sourceReference: reference,
      ...metadata,
    },
  });

  // 2. Update wallet document with new balances
  // We derive balances from ledger, but we also update the cached fields
  const walletRef = db.collection('wallets').doc(userId);
  await db.collection('wallets').doc(userId).update({
    availableBalance: FieldValue.increment(amount / 100),
    totalEarned: FieldValue.increment(amount / 100),
    updatedAt: new Date(),
  });

  // 3. Create a payment intent link if needed (for tracking)
  await db.collection('payment_intents').add({
    userId,
    reference: `EL-PAY-${reference}`,
    amount_minor: amount,
    gross_amount_minor: amount, // No fee for role earnings flowing through PayCore
    currency: 'XAF',
    status: 'succeeded',
    provider: 'internal',
    providerService: 'role-earnings',
    providerTransactionId: transactionId,
    externalReference: reference,
    metadata: {
      role,
      service,
      earningsType: 'role_earnings',
      sourceReference: reference,
      createdAt: new Date().toISOString(),
    },
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  return ledgerTransaction;
}

/**
 * Get the total earnings for a user by role.
 * Sums all credit transactions tagged as role earnings.
 * 
 * @param userId - The user's ID
 * @param role - The user's role (optional, returns all if not specified)
 * @returns Total earnings by role
 */
export async function getRoleEarningsTotal(
  userId: string,
  role?: string
) {
  const db = getDb();

  let earningsQuery = db.collection('wallet_ledger')
    .where('wallet_id', '==', userId)
    .where('transaction_type', '==', 'credit');

  if (role) {
    earningsQuery = earningsQuery.where('metadata.role', '==', role);
  }

  earningsQuery = earningsQuery.orderBy('created_at', 'asc');

  const snap = await earningsQuery.get();

  let totals: Record<string, number> = {};

  snap.forEach(doc => {
    const data = doc.data();
    const roleKey = data.metadata?.role || 'unknown';
    const amount = (data.amount_minor || 0) / 100; // convert to major units

    if (!totals[roleKey]) {
      totals[roleKey] = 0;
    }
    totals[roleKey] += amount;
  });

  return totals;
}

/**
 * Get all earnings for a user, regardless of role.
 * 
 * @param userId - The user's ID
 * @returns Total earnings across all roles
 */
export async function getAllRoleEarningsTotal(userId: string) {
  const db = getDb();

  const snap = await db.collection('wallet_ledger')
    .where('wallet_id', '==', userId)
    .where('transaction_type', '==', 'credit')
    .get();

  let total = 0;
  snap.forEach(doc => {
    const data = doc.data();
    total += (data.amount_minor || 0) / 100;
  });

  return total;
}

/**
 * Process a completed booking and record earnings through PayCore.
 * This is the integration point for bus bookings, handyman tasks, etc.
 * 
 * @param userId - The user/role ID
 * @param role - The user's role
 * @param bookingId - The booking identifier
 * @param earningsAmount - The amount to credit to the wallet
 * @param bookingReference - The booking reference
 * @returns The recorded earnings transaction
 */
export async function processCompletedBooking(
  userId: string,
  role: string,
  bookingId: string,
  earningsAmount: number,
  bookingReference: string
) {
  // Record the earnings through PayCore
  const transaction = await recordRoleEarnings(
    userId,
    role,
    earningsAmount,
    bookingReference,
    'booking',
    {
      bookingId,
      processedAt: new Date().toISOString(),
    }
  );

  // Notify about the earnings
  // TODO: Integrate with notification service
  // notifyEarnings(transaction);

  return transaction;
}