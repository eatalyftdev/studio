/**
 * EataLyft PayCore — Wallet Ledger
 * Immutable double-entry ledger for all wallet balance mutations.
 * Per SPEC #8: Every balance mutation requires an immutable payment_intents/payment_transactions entry;
 *   no direct UPDATE wallet SET balance = ....
 * Per SPEC #9: Two endpoints—collections and disbursements webhooks.
 * Every credit/debit is an immutable row with before/after balances.
 */

import { getDb } from '@/ai/firebase';
import { v4 as uuidv4 } from 'uuid';
import { logServerError } from '@/lib/error-logger';

/**
 * Create a payment intent record before calling the provider.
 * This is the canonical entry point for all payment flows.
 * The payment intent tracks the state from initiation through provider interaction to webhook finalization.
 */
export async function createPaymentIntent(input: {
  userId: string;
  reference: string;
  amount_minor: number;          // amount in minor units (e.g., XAF * 100)
  gross_amount_minor: number;    // gross amount including fees in minor units
  currency: string;
  status?: string;
  metadata?: Record<string, unknown>;
}) {
  const db = getDb();
  const paymentIntentId = uuidv4();

  const paymentIntent = {
    id: paymentIntentId,
    userId: input.userId,
    reference: input.reference,
    amount_minor: input.amount_minor,
    gross_amount_minor: input.gross_amount_minor,
    currency: input.currency,
    status: input.status || 'pending',
    provider: 'fapshi',
    providerService: input.metadata?.service || 'collections',
    providerTransactionId: null,
    externalReference: input.reference,
    metadata: {
      ...input.metadata,
      createdAt: new Date().toISOString(),
    },
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const ref = db.collection('payment_intents').doc(paymentIntentId);
  await ref.set(paymentIntent);

  return {
    id: paymentIntentId,
    ref,
    ...paymentIntent,
  };
}

/**
 * Record an immutable ledger transaction.
 * Every wallet mutation (credit, debit, fee, reversal) must have a corresponding ledger entry.
 * Balances are derived from the ledger, never from direct wallet UPDATE operations.
 * 
 * @param input.walletId - Firestore doc id (uid) or Supabase profile id
 * @param input.transaction_type - 'credit', 'debit', 'fee', 'reversal'
 * @param input.amount_minor - amount in minor units; negative for debit
 * @param input.before_balance_minor - balance before this transaction
 * @param input.after_balance_minor - balance after this transaction
 * @param input.currency - e.g., 'XAF'
 * @param input.reference - EATALYFT-* reference or provider transaction ID
 * @param input.paymentIntentId - link to payment_intents table
 * @param input.metadata - additional metadata
 */
export async function recordLedgerTransaction(input: {
  walletId: string;
  transaction_type: 'credit' | 'debit' | 'fee' | 'reversal';
  amount_minor: number;          // amount in minor units; negative for debit
  before_balance_minor: number;  // balance before this transaction
  after_balance_minor: number;   // balance after this transaction
  currency: string;
  reference: string;             // EATALYFT-* reference or provider transaction ID
  paymentIntentId: string;       // link to payment_intents table
  metadata?: Record<string, unknown>;
}) {
  const db = getDb();
  const ledgerId = uuidv4();

  const ledgerEntry = {
    id: ledgerId,
    wallet_id: input.walletId,
    transaction_type: input.transaction_type,
    amount_minor: input.amount_minor,
    before_balance_minor: input.before_balance_minor,
    after_balance_minor: input.after_balance_minor,
    currency: input.currency,
    reference: input.reference,
    payment_intent_id: input.paymentIntentId,
    created_at: new Date(),
    metadata: {
      ...input.metadata,
      recordedAt: new Date().toISOString(),
    },
  };

  const ref = db.collection('wallet_ledger').doc(ledgerId);
  await ref.set(ledgerEntry);

  return {
    id: ledgerId,
    ref,
    ...ledgerEntry,
  };
}
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

const supabase = createClient<Database>(
  process.env.SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);
/**
 * EataLyft PayCore — Wallet Ledger
 * Per SPEC #8: immutable ledger entries; no direct UPDATE wallet SET balance = ...
 */
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

const supabase = createClient<Database>(
  process.env.SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);
/**
 * EataLyft PayCore — Wallet Ledger
 * Per SPEC #8: immutable ledger entries; no direct UPDATE wallet SET balance = ...
 */
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

const supabase = createClient<Database>(
  process.env.SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);
/**
 * EataLyft PayCore — Wallet Ledger
 * Per SPEC #8: immutable ledger entries; no direct UPDATE wallet SET balance = ...
 */
export {};