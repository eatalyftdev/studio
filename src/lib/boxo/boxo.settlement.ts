/**
 * @fileOverview Boxo adapter — host-side settlement.
 *
 * When the user confirms a Boxo payment, the host must move the money and then
 * tell Boxo the final status. Settlement is pluggable so the orchestration can
 * be unit-tested without Firestore.
 *
 * The default `WalletSettlement` is the only handler that can move money today:
 * it debits the EataLyft wallet in a Firestore transaction and writes the
 * matching `transactions` row. Unknown service kinds fail closed with
 * `SERVICE_SETTLEMENT_UNAVAILABLE` rather than charging a user for a service
 * this adapter cannot fulfill.
 */
import { FieldValue } from 'firebase-admin/firestore';
import type { BoxoPaymentStatus } from './boxo.types';
import type { BoxoOrderIntentRecord, BoxoOrderPaymentRecord } from './boxo.order.store';

export interface BoxoSettlementResult {
  status: Extract<BoxoPaymentStatus, 'paid' | 'failed' | 'cancelled'>;
  failReason?: string;
}

export interface BoxoSettlement {
  settle(payment: BoxoOrderPaymentRecord, intent: BoxoOrderIntentRecord): Promise<BoxoSettlementResult>;
}

/** Service kinds this adapter can actually fulfill from a host wallet. */
export const SETTLEABLE_KINDS = new Set(['wallet', 'esim', 'giftcards', 'games', 'billpay', 'hotels']);

export class WalletSettlement implements BoxoSettlement {
  async settle(
    payment: BoxoOrderPaymentRecord,
    intent: BoxoOrderIntentRecord,
  ): Promise<BoxoSettlementResult> {
    if (!SETTLEABLE_KINDS.has(intent.kind)) {
      return { status: 'failed', failReason: 'SERVICE_SETTLEMENT_UNAVAILABLE' };
    }
    if (intent.currency !== 'XAF') {
      return { status: 'failed', failReason: 'CURRENCY_UNSUPPORTED' };
    }
    if (!Number.isInteger(payment.amount) || payment.amount < 0) {
      return { status: 'failed', failReason: 'INVALID_AMOUNT' };
    }
    if (payment.amount === 0) {
      return { status: 'paid' };
    }

    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    const walletRef = db.collection('wallets').doc(intent.uid);
    const paymentRef = db.collection('boxo_order_payments').doc(payment.id);

    try {
      await db.runTransaction(async (tx) => {
        const [walletSnap, paymentSnap] = await Promise.all([tx.get(walletRef), tx.get(paymentRef)]);
        const current = Number(walletSnap.data()?.balance ?? 0);
        const live = paymentSnap.data() as BoxoOrderPaymentRecord | undefined;
        // Another worker settled first — do not debit twice.
        if (live && live.status !== 'in_process') return;
        if (current < payment.amount) {
          throw new SettlementError('INSUFFICIENT_FUNDS');
        }
        const txRef = db.collection('transactions').doc();
        tx.set(walletRef, { balance: FieldValue.increment(-payment.amount), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        tx.set(txRef, {
          userId: intent.uid,
          type: 'boxo_order',
          amount: payment.amount,
          currency: 'XAF',
          ref: payment.miniappOrderId ?? payment.id,
          description: `Boxo ${intent.kind} order`,
          status: 'completed',
          createdAt: FieldValue.serverTimestamp(),
        });
        tx.set(paymentRef, { status: 'paid', updatedAt: new Date().toISOString() }, { merge: true });
      });
      return { status: 'paid' };
    } catch (err) {
      if (err instanceof SettlementError) return { status: 'failed', failReason: err.code };
      return { status: 'failed', failReason: 'SETTLEMENT_ERROR' };
    }
  }
}

export class SettlementError extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = 'SettlementError';
  }
}
