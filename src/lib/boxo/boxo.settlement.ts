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
export const SETTLEABLE_KINDS = new Set(['wallet', 'esim', 'giftcards', 'games', 'billpay', 'hotels', 'other']);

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
    const baseAmount = payment.amount;
    const customerAmount = payment.customerAmount ?? payment.amount;
    if (!Number.isInteger(baseAmount) || baseAmount < 0 || !Number.isInteger(customerAmount) || customerAmount < 0) {
      return { status: 'failed', failReason: 'INVALID_AMOUNT' };
    }
    if (customerAmount === 0) {
      return { status: 'paid' };
    }

    const platformFeeAmount = payment.pricingSnapshot?.platformFeeAmount ?? 0;
    const serviceMarkupAmount = payment.pricingSnapshot?.serviceMarkupAmount ?? 0;
    const totalEatalyftRevenue = platformFeeAmount + serviceMarkupAmount;
    // The monthly invoice is reconciled against Boxo's original order amount.
    // wholesale_total is retained as evidence, but is not assumed to be the
    // payable amount unless the commercial model is explicitly switched to prepaid.
    const platformUid = process.env.ADMIN_UID;
    if (totalEatalyftRevenue > 0 && (!platformUid || platformUid === intent.uid)) {
      return { status: 'failed', failReason: 'PLATFORM_WALLET_NOT_CONFIGURED' };
    }

    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    const walletRef = db.collection('wallets').doc(intent.uid);
    const customerUserRef = db.collection('users').doc(intent.uid);
    const paymentRef = db.collection('boxo_order_payments').doc(payment.id);
    const platformWalletRef = platformUid
      ? db.collection('wallets').doc(platformUid)
      : null;
    const platformUserRef = platformUid
      ? db.collection('users').doc(platformUid)
      : null;
    const customerTransactionRef = db.collection('transactions').doc(`boxo-${payment.id}`);
    const customerSubTransactionRef = db.collection('users').doc(intent.uid).collection('transactions').doc(`boxo-${payment.id}`);
    const platformTransactionRef = platformUid
      ? db.collection('transactions').doc(`boxo-fee-${payment.id}`)
      : null;
    const platformSubTransactionRef = platformUid && platformTransactionRef
      ? db.collection('users').doc(platformUid).collection('transactions').doc(platformTransactionRef.id)
      : null;
    const journalId = `boxo-${payment.id}`;

    try {
      await db.runTransaction(async (tx) => {
        const [walletSnap, paymentSnap] = await Promise.all([
          tx.get(walletRef),
          tx.get(paymentRef),
        ]);
        const live = paymentSnap.data() as BoxoOrderPaymentRecord | undefined;
        if (!live) throw new SettlementError('ORDER_PAYMENT_NOT_FOUND');
        // Another worker settled first — do not debit or credit twice.
        if (live.status !== 'in_process') return;

        const current = Number(walletSnap.data()?.balance ?? 0);
        if (current < customerAmount) {
          throw new SettlementError('INSUFFICIENT_FUNDS');
        }

        tx.set(walletRef, {
          balance: FieldValue.increment(-customerAmount),
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        tx.set(customerUserRef, {
          'wallet.balance': FieldValue.increment(-customerAmount),
        }, { merge: true });

        const customerTransaction = {
          userId: intent.uid,
          type: 'boxo_order',
          amount: -customerAmount,
          baseAmount,
          serviceMarkup: serviceMarkupAmount,
          platformFee: platformFeeAmount,
          currency: 'XAF',
          ref: payment.miniappOrderId ?? payment.id,
          description: `Boxo ${intent.kind} order`,
          status: 'completed',
          pricingVersion: payment.pricingSnapshot?.pricingVersion ?? null,
          createdAt: FieldValue.serverTimestamp(),
        };
        tx.set(customerTransactionRef, customerTransaction, { merge: false });
        tx.set(customerSubTransactionRef, customerTransaction, { merge: false });

        if (platformWalletRef && platformUserRef && platformUid && totalEatalyftRevenue > 0) {
          tx.set(platformWalletRef, {
            balance: FieldValue.increment(totalEatalyftRevenue),
            currency: 'XAF',
            updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true });
          tx.set(platformUserRef, {
            'wallet.balance': FieldValue.increment(totalEatalyftRevenue),
          }, { merge: true });
          const platformTransaction = {
            userId: platformUid,
            type: 'boxo_platform_fee_credit',
            amount: totalEatalyftRevenue,
            baseAmount,
            serviceMarkup: serviceMarkupAmount,
            platformFee: platformFeeAmount,
            currency: 'XAF',
            ref: payment.miniappOrderId ?? payment.id,
            description: `EataLyft revenue from Boxo ${intent.kind} order`,
            status: 'completed',
            createdAt: FieldValue.serverTimestamp(),
          };
          tx.set(platformTransactionRef!, platformTransaction, { merge: false });
          if (platformSubTransactionRef) {
            tx.set(platformSubTransactionRef, platformTransaction, { merge: false });
          }
        }

        // Balanced, append-only journal: customer debit = EataLyft revenue
        // credits + Boxo wholesale payable. XAF amounts are whole units.
        const journal = db.collection('financial_ledger');
        tx.create(journal.doc(`${journalId}-customer-debit`), {
          journalId,
          accountType: 'customer_wallet',
          accountId: intent.uid,
          direction: 'debit',
          amountXaf: customerAmount,
          currency: 'XAF',
          reference: payment.miniappOrderId ?? payment.id,
          service: 'boxo',
          pricingSnapshot: payment.pricingSnapshot ?? null,
          createdAt: FieldValue.serverTimestamp(),
        });
        if (totalEatalyftRevenue > 0 && platformUid) {
          tx.create(journal.doc(`${journalId}-platform-revenue`), {
            journalId,
            accountType: 'platform_wallet',
            accountId: platformUid,
            direction: 'credit',
            amountXaf: totalEatalyftRevenue,
            currency: 'XAF',
            reference: payment.miniappOrderId ?? payment.id,
            service: 'boxo',
            pricingSnapshot: payment.pricingSnapshot ?? null,
            createdAt: FieldValue.serverTimestamp(),
          });
        }
        tx.create(journal.doc(`${journalId}-boxo-payable`), {
          journalId,
          accountType: 'provider_payable',
          accountId: 'BOXO',
          direction: 'credit',
          amountXaf: baseAmount,
          currency: 'XAF',
          reference: payment.miniappOrderId ?? payment.id,
          service: 'boxo',
          wholesaleAmountKnown: payment.boxoWholesaleAmount !== null && payment.boxoWholesaleAmount !== undefined,
          boxoWholesaleAmount: payment.boxoWholesaleAmount ?? null,
          originalBoxoAmount: baseAmount,
          customerTotal: customerAmount,
          status: 'pending_invoice_reconciliation',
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
