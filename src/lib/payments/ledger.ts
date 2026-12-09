/**
 * EataLyft PayCore — MariaDB wallet ledger adapter.
 * Ledger entries are immutable; balances are changed only inside an InnoDB transaction.
 */
import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery, dbExecute } from '@/lib/db/mysql';
import { postLedgerTransaction } from '@/lib/payments/mariadb-ledger';

export async function createPaymentIntent(input: {
  userId: string; reference: string; amount_minor: number; gross_amount_minor: number;
  currency: string; status?: string; metadata?: Record<string, unknown>;
}) {
  if (!Number.isSafeInteger(input.amount_minor) || input.amount_minor < 0 ||
      !Number.isSafeInteger(input.gross_amount_minor) || input.gross_amount_minor < 0) {
    throw new Error('INVALID_PAYMENT_INTENT_AMOUNT');
  }
  const id = randomUUID();
  const provider = String(input.metadata?.provider || 'fapshi');
  const providerService = String(input.metadata?.service || 'collections');
  await dbExecute(
    `INSERT INTO payment_intents
     (id,uid,reference,provider,provider_service,status,currency,amount_minor,fee_minor,gross_amount_minor,external_reference,metadata)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id,input.userId,input.reference,provider,providerService,input.status || 'pending',
     input.currency,input.amount_minor,Math.max(0,input.gross_amount_minor-input.amount_minor),
     input.gross_amount_minor,input.reference,JSON.stringify(input.metadata || {})],
  );
  return { id, userId:input.userId, reference:input.reference, amount_minor:input.amount_minor,
    gross_amount_minor:input.gross_amount_minor, currency:input.currency,
    status:input.status || 'pending', provider, providerService };
}

async function accountId(uid: string, kind: 'user_wallet'|'agency_wallet'|'platform_revenue'|'platform_fees'|'provider_clearing') {
  if (kind === 'platform_revenue' || kind === 'platform_fees' || kind === 'provider_clearing') {
    await dbExecute(
      `INSERT IGNORE INTO ledger_accounts (owner_uid,kind,currency,balance_minor,status)
       VALUES ('__PLATFORM__',?,'XAF',0,'active')`,[kind],
    );
  } else {
    await dbExecute(
      `INSERT IGNORE INTO wallets (uid,currency,available_balance_minor,total_earned_minor,status)
       VALUES (?,'XAF',0,0,'active')`,[uid],
    );
    await dbExecute(
      `INSERT IGNORE INTO ledger_accounts (owner_uid,kind,currency,balance_minor,status)
       VALUES (?,?,'XAF',0,'active')`,[uid,kind],
    );
  }
  const owner = kind.startsWith('platform_') || kind === 'provider_clearing' ? '__PLATFORM__' : uid;
  const rows = await dbQuery<RowDataPacket[]>(
    'SELECT id FROM ledger_accounts WHERE owner_uid=? AND kind=? AND currency=? LIMIT 1',
    [owner,kind,'XAF'],
  );
  if (!rows[0]) throw new Error('LEDGER_ACCOUNT_PROVISION_FAILED');
  return Number(rows[0].id);
}

export async function recordLedgerTransaction(input: {
  walletId: string;
  transaction_type: 'credit'|'debit'|'fee'|'reversal';
  amount_minor: number;
  before_balance_minor: number;
  after_balance_minor: number;
  currency: string;
  reference: string;
  paymentIntentId: string;
  metadata?: Record<string, unknown>;
  servicePayment?: { uid:string; missionType:string; missionId:string; serviceVertical:string; amountMinor:number; idempotencyKey:string; metadata?:Record<string,unknown> };
  servicePaymentUpdate?: { missionType:string; missionId:string; status:'refunded' };
  outboxEvent?: { eventKey:string; eventType:string; aggregateId:string; payload:Record<string,unknown> };
}) {
  if (input.transaction_type === 'reversal') throw new Error('REVERSAL_REQUIRES_EXPLICIT_REVERSAL_TRANSACTION');
  const amount = Math.abs(input.amount_minor);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('INVALID_LEDGER_AMOUNT');
  const walletAccount = await accountId(input.walletId,'user_wallet');
  const platformAccount = await accountId('__PLATFORM__',
    input.transaction_type === 'credit' ? 'provider_clearing' :
    input.transaction_type === 'fee' ? 'platform_fees' : 'platform_revenue');
  const isCredit = input.transaction_type === 'credit';
  const transaction = await postLedgerTransaction({
    idempotencyKey: input.paymentIntentId,
    transactionType: input.transaction_type,
    serviceVertical: String(input.metadata?.service || input.metadata?.serviceVertical || 'wallet'),
    reference: input.reference,
    currency: input.currency || 'XAF',
    grossAmountMinor: amount,
    feeAmountMinor: input.transaction_type === 'fee' ? amount : 0,
    netAmountMinor: amount,
    metadata: { ...input.metadata, paymentIntentId: input.paymentIntentId },
    servicePayment: input.servicePayment,
    servicePaymentUpdate: input.servicePaymentUpdate,
    outboxEvent: input.outboxEvent,
    legs: [
      { accountId:platformAccount, direction:isCredit?'debit':'credit', amountMinor:amount,
        entryType:input.transaction_type === 'credit'?'wallet_funding_clearing':'wallet_settlement', reference:input.reference },
      { accountId:walletAccount, direction:isCredit?'credit':'debit', amountMinor:amount,
        entryType:input.transaction_type === 'credit' && input.metadata?.earningsType === 'role_earnings' ? 'role_earnings' : (input.transaction_type === 'credit' ? 'wallet_credit' : input.transaction_type), reference:input.reference,
        metadata:input.metadata },
    ],
  });
  const rows = await dbQuery<RowDataPacket[]>(
    'SELECT id,created_at FROM ledger_transactions WHERE id=? LIMIT 1',[transaction.transactionId],
  );
  return {
    id: transaction.transactionId,
    wallet_id: input.walletId,
    transaction_type: input.transaction_type,
    amount_minor: amount,
    currency: input.currency,
    reference: input.reference,
    payment_intent_id: input.paymentIntentId,
    created_at: rows[0]?.created_at || new Date(),
    metadata: input.metadata || {},
    duplicate: transaction.duplicate,
  };
}

export async function getWalletBalanceFromLedger(walletId: string): Promise<number> {
  const rows = await dbQuery<RowDataPacket[]>(
    `SELECT balance_minor FROM ledger_accounts
     WHERE owner_uid=? AND kind IN ('user_wallet','agency_wallet') AND currency='XAF' LIMIT 1`,
    [walletId],
  );
  return rows[0] ? Number(rows[0].balance_minor) / 100 : 0;
}
