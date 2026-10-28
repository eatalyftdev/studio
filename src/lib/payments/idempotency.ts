/**
 * EataLyft PayCore — Idempotency
 * Implements idempotency at three levels:
 *   1. API request - idempotency_key
 *   2. Provider transaction - provider_transaction_id
 *   3. Webhook event - provider_event_id / event hash
 * All must have appropriate unique constraints.
 * Per SPEC #14: Idempotency at three levels.
 */

import { getDb } from '@/ai/firebase';
import { logServerError } from '@/lib/error-logger';

/**
 * Check if an idempotency key already exists for a user.
 * This prevents duplicate API requests with the same key.
 * 
 * @param idempotencyKey - The client-generated idempotency key
 * @returns Existing transaction/document if found, null if not
 */
export async function checkIdempotencyKey(idempotencyKey: string) {
  try {
    const db = getDb();

    // Check across different tables that might use idempotency keys
    const checks: Promise<FirebaseFirestore.QuerySnapshot<FirebaseFirestore.DocumentData, FirebaseFirestore.DocumentData>>[] = [];

    // 1. Check payment_intents
    checks.push(
      db.collection('payment_intents')
        .where('metadata.idempotencyKey', '==', idempotencyKey)
        .limit(1)
        .get()
    );

    // 2. Check payouts
    checks.push(
      db.collection('payouts')
        .where('metadata.idempotencyKey', '==', idempotencyKey)
        .limit(1)
        .get()
    );

    // 3. Check wallet_ledger
    checks.push(
      db.collection('wallet_ledger')
        .where('metadata.idempotencyKey', '==', idempotencyKey)
        .limit(1)
        .get()
    );

    const results = await Promise.all(checks);

    for (const snap of results) {
      if (!snap.empty) {
        const doc = snap.docs[0];
        const data = doc.data();
        return {
          exists: true,
          collection: doc.ref.id,
          documentId: doc.id,
          data,
        };
      }
    }

    return { exists: false };
  } catch (error) {
    logServerError({ title: 'check_idempotency_key', userMessage: (error as Error).message, rawError: (error as Error).message, extra: { idempotencyKey } });
    return { exists: false, error: (error as Error).message };
  }
}

/**
 * Record an idempotency key usage.
 * Should be called after a successful transaction to prevent retries.
 * 
 * @param idempotencyKey - The client-generated idempotency key
 * @param transactionType - Type of transaction ('payment', 'payout', 'webhook')
 * @param documentId - The document ID where the key was recorded
 * @returns Success status
 */
export async function recordIdempotencyKey(
  idempotencyKey: string,
  transactionType: 'payment' | 'payout' | 'webhook',
  documentId: string
) {
  try {
    const db = getDb();

    await db.collection('idempotency_keys').add({
      idempotencyKey,
      transactionType,
      documentId,
      usedAt: new Date(),
      createdAt: new Date(),
    });

    return { success: true };
  } catch (error) {
    logServerError({ title: 'record_idempotency_key', userMessage: (error as Error).message, rawError: (error as Error).message, extra: { idempotencyKey, transactionType, documentId } });
    return { success: false, error: (error as Error).message };
  }
}

/**
 * Webhook idempotency check.
 * Verifies if a webhook event has already been processed.
 * Per SPEC #12: Sending the exact same webhook 10 times must result in one financial mutation.
 * 
 * @param providerEventId - The provider's event ID or webhook event hash
 * @returns Existing processing status if found
 */
export async function checkWebhookIdempotency(providerEventId: string) {
  try {
    const db = getDb();

    // Check reconciliation_exceptions for this event
    const exceptionSnap = await db.collection('reconciliation_exceptions')
      .where('metadata.providerEventId', '==', providerEventId)
      .limit(1)
      .get();

    if (!exceptionSnap.empty) {
      const doc = exceptionSnap.docs[0];
      const data = doc.data();
      return {
        alreadyProcessed: true,
        status: data.status,
        runId: data.runId,
        documentId: doc.id,
      };
    }

    // Check payment_intents for duplicate provider_transaction_id
    const piSnap = await db.collection('payment_intents')
      .where('provider_transaction_id', '==', providerEventId)
      .limit(1)
      .get();

    if (!piSnap.empty) {
      const doc = piSnap.docs[0];
      const data = doc.data();
      return {
        alreadyProcessed: true,
        status: data.status,
        collection: 'payment_intents',
        documentId: doc.id,
      };
    }

    // Check payouts for duplicate provider_transaction_id
    const payoutSnap = await db.collection('payouts')
      .where('provider_transaction_id', '==', providerEventId)
      .limit(1)
      .get();

    if (!payoutSnap.empty) {
      const doc = payoutSnap.docs[0];
      const data = doc.data();
      return {
        alreadyProcessed: true,
        status: data.status,
        collection: 'payouts',
        documentId: doc.id,
      };
    }

    return { alreadyProcessed: false };
  } catch (error) {
    logServerError({ title: 'check_webhook_idempotency', userMessage: (error as Error).message, rawError: (error as Error).message, extra: { providerEventId } });
    return { alreadyProcessed: false, error: (error as Error).message };
  }
}