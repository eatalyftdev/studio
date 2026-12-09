/**
 * Boxo host-side settlement.
 *
 * All financial mutations are posted through the MariaDB double-entry ledger.
 * No Firestore wallet, user balance or financial_ledger writes are permitted.
 */
import type { RowDataPacket } from 'mysql2/promise';
import { dbExecute, dbQuery } from '@/lib/db/mysql';
import { postLedgerTransaction } from '@/lib/payments/mariadb-ledger';
import type { BoxoPaymentStatus } from './boxo.types';
import type { BoxoOrderIntentRecord, BoxoOrderPaymentRecord } from './boxo.order.store';

export interface BoxoSettlementResult {
  status: Extract<BoxoPaymentStatus, 'paid' | 'failed' | 'cancelled'>;
  failReason?: string;
}

export interface BoxoSettlement {
  settle(payment: BoxoOrderPaymentRecord, intent: BoxoOrderIntentRecord): Promise<BoxoSettlementResult>;
}

/** Service kinds supported by the wallet settlement path. */
export const SETTLEABLE_KINDS = new Set([
  'wallet', 'esim', 'giftcards', 'games', 'billpay', 'hotels', 'other',
]);

function toMinor(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) throw new Error(`INVALID_${label.toUpperCase()}`);
  const minor = Math.round(value * 100);
  if (!Number.isSafeInteger(minor)) throw new Error(`INVALID_${label.toUpperCase()}`);
  return minor;
}

export class SettlementError extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = 'SettlementError';
  }
}

export class WalletSettlement implements BoxoSettlement {
  async settle(
    payment: BoxoOrderPaymentRecord,
    intent: BoxoOrderIntentRecord,
  ): Promise<BoxoSettlementResult> {
    if (!SETTLEABLE_KINDS.has(intent.kind)) {
      return { status: 'failed', failReason: 'SERVICE_SETTLEMENT_UNAVAILABLE' };
    }
    if (intent.currency !== 'XAF' || payment.currency !== 'XAF') {
      return { status: 'failed', failReason: 'CURRENCY_UNSUPPORTED' };
    }

    const baseAmount = payment.amount;
    const customerAmount = payment.customerAmount ?? payment.amount;
    const serviceMarkup = payment.pricingSnapshot?.serviceMarkupAmount ?? 0;
    const platformFee = payment.pricingSnapshot?.platformFeeAmount ?? 0;
    const totalFees = serviceMarkup + platformFee;

    if (![baseAmount, customerAmount, serviceMarkup, platformFee].every(Number.isSafeInteger) ||
        baseAmount < 0 || customerAmount < baseAmount || serviceMarkup < 0 || platformFee < 0 ||
        customerAmount !== baseAmount + totalFees) {
      return { status: 'failed', failReason: 'INVALID_PRICING_SNAPSHOT' };
    }
    if (customerAmount === 0) return { status: 'paid' };

    try {
      const wallets = await dbQuery<(RowDataPacket & { uid: string; status: string })[]>(
        "SELECT uid,status FROM wallets WHERE uid=? LIMIT 1",
        [intent.uid],
      );
      if (!wallets[0] || wallets[0].status !== 'active') {
        return { status: 'failed', failReason: 'WALLET_NOT_FOUND_OR_INACTIVE' };
      }

      await dbExecute(
        `INSERT IGNORE INTO ledger_accounts (owner_uid,kind,currency,balance_minor,status)
         VALUES (?,'user_wallet','XAF',0,'active'),
                ('__PLATFORM__','provider_clearing','XAF',0,'active'),
                ('__PLATFORM__','platform_revenue','XAF',0,'active'),
                ('__PLATFORM__','platform_fees','XAF',0,'active')`,
        [intent.uid],
      );

      const accountRows = await dbQuery<(RowDataPacket & { id: number; owner_uid: string; kind: string })[]>(
        `SELECT id,owner_uid,kind FROM ledger_accounts
          WHERE currency='XAF' AND status='active'
            AND ((owner_uid=? AND kind='user_wallet')
              OR (owner_uid='__PLATFORM__' AND kind IN ('provider_clearing','platform_revenue','platform_fees')))`,
        [intent.uid],
      );
      const accountIds = new Map(accountRows.map(row => [`${row.owner_uid}:${row.kind}`, Number(row.id)]));
      const customerAccountId = accountIds.get(`${intent.uid}:user_wallet`);
      const providerAccountId = accountIds.get('__PLATFORM__:provider_clearing');
      const revenueAccountId = accountIds.get('__PLATFORM__:platform_revenue');
      const feeAccountId = accountIds.get('__PLATFORM__:platform_fees');
      if (!customerAccountId || !providerAccountId || !revenueAccountId || !feeAccountId) {
        return { status: 'failed', failReason: 'LEDGER_ACCOUNT_PROVISION_FAILED' };
      }

      const customerMinor = toMinor(customerAmount, 'customer_total');
      const baseMinor = toMinor(baseAmount, 'boxo_base_amount');
      const markupMinor = toMinor(serviceMarkup, 'service_markup');
      const feeMinor = toMinor(platformFee, 'platform_fee');
      const legs = [
        {
          accountId: customerAccountId, direction: 'debit' as const,
          amountMinor: customerMinor, entryType: 'boxo_customer_payment',
          reference: payment.miniappOrderId ?? payment.id,
        },
        ...(baseMinor > 0 ? [{
          accountId: providerAccountId, direction: 'credit' as const,
          amountMinor: baseMinor, entryType: 'boxo_provider_payable',
          reference: payment.miniappOrderId ?? payment.id,
        }] : []),
        ...(markupMinor > 0 ? [{
          accountId: revenueAccountId, direction: 'credit' as const,
          amountMinor: markupMinor, entryType: 'boxo_service_markup',
          reference: payment.miniappOrderId ?? payment.id,
        }] : []),
        ...(feeMinor > 0 ? [{
          accountId: feeAccountId, direction: 'credit' as const,
          amountMinor: feeMinor, entryType: 'boxo_platform_fee',
          reference: payment.miniappOrderId ?? payment.id,
        }] : []),
      ];

      const posted = await postLedgerTransaction({
        idempotencyKey: `boxo-order-payment:${payment.id}`,
        transactionType: 'boxo_order_payment',
        serviceVertical: 'boxo',
        reference: payment.miniappOrderId ?? payment.id,
        currency: 'XAF',
        grossAmountMinor: customerMinor,
        feeAmountMinor: markupMinor + feeMinor,
        netAmountMinor: baseMinor,
        createdBy: intent.uid,
        metadata: {
          service: 'boxo',
          kind: intent.kind,
          uid: intent.uid,
          appId: payment.appId,
          clientId: payment.clientId,
          miniappOrderId: payment.miniappOrderId,
          orderPaymentId: payment.id,
          pricingSnapshot: payment.pricingSnapshot ?? null,
          boxoWholesaleAmount: payment.boxoWholesaleAmount ?? null,
        },
        legs,
      });
      return { status: 'paid' };
    } catch (error) {
      const code = error instanceof Error ? error.message : 'SETTLEMENT_ERROR';
      if (code === 'INSUFFICIENT_BALANCE') return { status: 'failed', failReason: 'INSUFFICIENT_FUNDS' };
      if (code === 'LEDGER_ACCOUNT_INACTIVE' || code === 'LEDGER_ACCOUNT_NOT_FOUND') {
        return { status: 'failed', failReason: 'LEDGER_ACCOUNT_UNAVAILABLE' };
      }
      return { status: 'failed', failReason: code.slice(0, 500) };
    }
  }
}
