import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { withMysqlTransaction } from '@/lib/db/mysql';

type Direction = 'debit' | 'credit';
export interface LedgerLeg {
  accountId: number;
  direction: Direction;
  amountMinor: number;
  entryType: string;
  reference?: string | null;
  metadata?: Record<string, unknown>;
}
export interface PostLedgerInput {
  idempotencyKey: string;
  transactionType: string;
  serviceVertical?: string | null;
  reference?: string | null;
  currency?: string;
  grossAmountMinor?: number;
  feeAmountMinor?: number;
  netAmountMinor?: number;
  createdBy?: string | null;
  metadata?: Record<string, unknown>;
  servicePayment?: { uid:string; missionType:string; missionId:string; serviceVertical:string; amountMinor:number; idempotencyKey:string; metadata?:Record<string,unknown> };
  servicePaymentUpdate?: { missionType:string; missionId:string; status:'refunded' };
  outboxEvent?: { eventKey:string; eventType:string; aggregateId:string; payload:Record<string,unknown> };
  legs: LedgerLeg[];
}

function assertPositiveInteger(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`INVALID_${label.toUpperCase()}`);
}

export async function postLedgerTransaction(input: PostLedgerInput) {
  if (!input.idempotencyKey.trim()) throw new Error('IDEMPOTENCY_KEY_REQUIRED');
  if (input.legs.length < 2) throw new Error('LEDGER_REQUIRES_TWO_OR_MORE_LEGS');
  const currency = input.currency || 'XAF';
  let debits = 0, credits = 0;
  for (const leg of input.legs) {
    assertPositiveInteger(leg.amountMinor, 'amount_minor');
    if (leg.direction === 'debit') debits += leg.amountMinor;
    else credits += leg.amountMinor;
  }
  if (!Number.isSafeInteger(debits) || debits !== credits) {
    throw new Error('LEDGER_UNBALANCED');
  }

  return withMysqlTransaction(async connection => {
    const [existing] = await connection.execute<RowDataPacket[]>(
      'SELECT id FROM ledger_transactions WHERE idempotency_key = ? LIMIT 1',
      [input.idempotencyKey],
    );
    if (existing.length) return { transactionId: existing[0].id as string, duplicate: true };

    const accountIds = [...new Set(input.legs.map(leg => leg.accountId))].sort((a,b) => a-b);
    const placeholders = accountIds.map(() => '?').join(',');
    const [accountRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id, owner_uid, kind, balance_minor, currency, status FROM ledger_accounts WHERE id IN (${placeholders}) ORDER BY id FOR UPDATE`,
      accountIds,
    );
    if (accountRows.length !== accountIds.length) throw new Error('LEDGER_ACCOUNT_NOT_FOUND');
    const accounts = new Map<number, { balance: bigint; currency: string; status: string; kind: string }>();
    for (const row of accountRows) {
      accounts.set(Number(row.id), { balance: BigInt(row.balance_minor), currency: row.currency, status: row.status, kind: row.kind });
    }
    for (const leg of input.legs) {
      const account = accounts.get(leg.accountId)!;
      if (account.status !== 'active') throw new Error('LEDGER_ACCOUNT_INACTIVE');
      if (account.currency !== currency) throw new Error('LEDGER_CURRENCY_MISMATCH');
      const delta = BigInt(leg.amountMinor) * (leg.direction === 'credit' ? 1n : -1n);
      const next = account.balance + delta;
      if (next < 0n && (account.kind === 'user_wallet' || account.kind === 'agency_wallet')) throw new Error('INSUFFICIENT_BALANCE');
      account.balance = next;
    }

    const transactionId = randomUUID();
    const [insertResult] = await connection.execute<any>(
      `INSERT IGNORE INTO ledger_transactions
       (id,idempotency_key,reference,transaction_type,service_vertical,status,currency,gross_amount_minor,fee_amount_minor,net_amount_minor,metadata,created_by)
       VALUES (?,?,?,?,?,'posted',?,?,?,?,?,?)`,
      [transactionId,input.idempotencyKey,input.reference ?? null,input.transactionType,
       input.serviceVertical ?? null,currency,input.grossAmountMinor ?? debits,
       input.feeAmountMinor ?? 0,input.netAmountMinor ?? credits,
       JSON.stringify(input.metadata ?? {}),input.createdBy ?? null],
    );
    if (insertResult.affectedRows === 0) {
      const [duplicateRows] = await connection.execute(
        'SELECT id FROM ledger_transactions WHERE idempotency_key = ? LIMIT 1', [input.idempotencyKey]
      );
      if (!duplicateRows[0]) throw new Error('LEDGER_IDEMPOTENCY_CONFLICT');
      return { transactionId: duplicateRows[0].id, duplicate: true };
    }

    // Apply legs in their declared order; persist each exact post-leg balance.
    const current = new Map<number, bigint>();
    for (const [id, row] of accountRows.map((r: any) => [Number(r.id), r] as const)) current.set(id, BigInt(row.balance_minor));
    for (const leg of input.legs) {
      const delta = BigInt(leg.amountMinor) * (leg.direction === 'credit' ? 1n : -1n);
      const after = current.get(leg.accountId)! + delta;
      current.set(leg.accountId, after);
      await connection.execute(
        `INSERT INTO ledger_entries
         (transaction_id,account_id,direction,amount_minor,balance_after_minor,currency,entry_type,reference,metadata)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [transactionId,leg.accountId,leg.direction,leg.amountMinor,after.toString(),currency,
         leg.entryType,leg.reference ?? input.reference ?? null,JSON.stringify(leg.metadata ?? {})],
      );
    }
    for (const [id, account] of accounts) {
      await connection.execute('UPDATE ledger_accounts SET balance_minor = ? WHERE id = ?', [account.balance.toString(), id]);
      const source = accountRows.find((row: any) => Number(row.id) === id) as any;
      if (source && (source.kind === 'user_wallet' || source.kind === 'agency_wallet')) {
        await connection.execute('UPDATE wallets SET available_balance_minor = ? WHERE uid = ?', [account.balance.toString(), source.owner_uid]);
      }
      if (source?.kind === 'user_wallet' && input.legs.some(leg => leg.accountId === id && leg.direction === 'credit' && leg.entryType === 'role_earnings')) {
        const earned = input.legs.filter(leg => leg.accountId === id && leg.direction === 'credit' && leg.entryType === 'role_earnings').reduce((sum,leg)=>sum+leg.amountMinor,0);
        if (earned > 0) await connection.execute('UPDATE wallets SET total_earned_minor = total_earned_minor + ? WHERE uid = ?', [earned, source.owner_uid]);
      }
    }
    if (input.servicePayment) {
      const payment=input.servicePayment;
      await connection.execute(
        `INSERT INTO service_payment_links
         (uid,mission_type,mission_id,service_vertical,status,amount_minor,currency,ledger_transaction_id,idempotency_key,metadata)
         VALUES (?,?,?,?,'paid',?,'XAF',?,?,?)`,
        [payment.uid,payment.missionType,payment.missionId,payment.serviceVertical,
         payment.amountMinor,transactionId,payment.idempotencyKey,JSON.stringify(payment.metadata||{})],
      );
    }
    if (input.servicePaymentUpdate) {
      const update=input.servicePaymentUpdate;
      const [updated]=await connection.execute<any>(
        `UPDATE service_payment_links SET status='refunded',refund_ledger_transaction_id=?,refunded_at=UTC_TIMESTAMP(3)
         WHERE mission_type=? AND mission_id=? AND status='paid' AND refund_ledger_transaction_id IS NULL`,
        [transactionId,update.missionType,update.missionId],
      );
      if(updated.affectedRows!==1)throw new Error('SERVICE_PAYMENT_NOT_REFUNDABLE');
    }
    if (input.outboxEvent) {
      const event=input.outboxEvent;
      await connection.execute(
        `INSERT IGNORE INTO outbox_events (event_key,event_type,aggregate_id,payload,status)
         VALUES (?,?,?,?,'pending')`,
        [event.eventKey,event.eventType,event.aggregateId,JSON.stringify({...event.payload,ledgerTransactionId:transactionId})],
      );
    }
    return { transactionId, duplicate: false };
  });
}

export async function postBusTicketSettlement(input: {
  ticketId: string; passengerUid: string; agencyUid: string; tripId: string;
  ticketFareMinor: number; platformFeeMinor?: number; idempotencyKey: string;
}) {
  const fee = 20000;
  if (input.platformFeeMinor !== undefined && input.platformFeeMinor !== fee) throw new Error('BUS_PLATFORM_FEE_FIXED_AT_200_XAF');
  assertPositiveInteger(input.ticketFareMinor, 'ticket_fare_minor');
  if (!Number.isSafeInteger(fee) || fee < 0) throw new Error('INVALID_PLATFORM_FEE');
  const total = input.ticketFareMinor + fee;
  if (!Number.isSafeInteger(total)) throw new Error('INVALID_TOTAL');
  return withMysqlTransaction(async connection => {
    const [existing] = await connection.execute<RowDataPacket[]>(
      'SELECT id,ledger_transaction_id FROM bus_ticket_settlements WHERE ticket_id = ? LIMIT 1 FOR UPDATE',
      [input.ticketId],
    );
    if (existing.length) return { settlementId: existing[0].id, transactionId: existing[0].ledger_transaction_id, duplicate: true };

    await connection.execute(
      `INSERT IGNORE INTO wallets (uid,currency,available_balance_minor,total_earned_minor,status)
       VALUES (?,'XAF',0,0,'active'),(?,'XAF',0,0,'active')`,
      [input.passengerUid,input.agencyUid],
    );
    await connection.execute(
      `INSERT IGNORE INTO ledger_accounts (owner_uid,kind,currency,balance_minor,status)
       VALUES (?,'user_wallet','XAF',0,'active'),(?,'agency_wallet','XAF',0,'active'),
       ('__PLATFORM__','platform_fees','XAF',0,'active')`,
      [input.passengerUid,input.agencyUid],
    );
    const [accounts] = await connection.execute<RowDataPacket[]>(
      `SELECT id,owner_uid,kind,balance_minor,currency,status FROM ledger_accounts
       WHERE (owner_uid = ? AND kind = 'user_wallet') OR
             (owner_uid = ? AND kind = 'agency_wallet') OR
             (owner_uid = '__PLATFORM__' AND kind = 'platform_fees')
       ORDER BY id FOR UPDATE`,
      [input.passengerUid,input.agencyUid],
    );
    const byKey = new Map(accounts.map((r:any) => [`${r.owner_uid}:${r.kind}`,r]));
    const passenger = byKey.get(`${input.passengerUid}:user_wallet`) as any;
    const agency = byKey.get(`${input.agencyUid}:agency_wallet`) as any;
    const platform = byKey.get('__PLATFORM__:platform_fees') as any;
    if (!passenger || !agency || !platform) throw new Error('BUS_SETTLEMENT_ACCOUNT_MISSING');
    if ([passenger,agency,platform].some((a:any)=>a.status!=='active' || a.currency!=='XAF')) throw new Error('BUS_SETTLEMENT_ACCOUNT_INVALID');
    if (BigInt(passenger.balance_minor) < BigInt(total)) throw new Error('INSUFFICIENT_BALANCE');

    const [existingKey] = await connection.execute(
      'SELECT id FROM ledger_transactions WHERE idempotency_key = ? LIMIT 1', [input.idempotencyKey]
    );
    if (existingKey[0]) throw new Error('BUS_SETTLEMENT_IDEMPOTENCY_CONFLICT');
    const ledgerId = randomUUID();
    const legs = [
      { account: passenger, direction: 'debit', amount: total, type: 'bus_ticket_payment' },
      { account: agency, direction: 'credit', amount: input.ticketFareMinor, type: 'bus_ticket_fare' },
      ...(fee > 0 ? [{ account: platform, direction: 'credit', amount: fee, type: 'bus_platform_fee' }] : []),
    ];
    const [busInsert] = await connection.execute<any>(
      `INSERT IGNORE INTO ledger_transactions
       (id,idempotency_key,reference,transaction_type,service_vertical,status,currency,gross_amount_minor,fee_amount_minor,net_amount_minor,metadata)
       VALUES (?,?,?,'bus_ticket_sale','bus','posted','XAF',?,?,?,?)`,
      [ledgerId,input.idempotencyKey,input.ticketId,total,fee,input.ticketFareMinor,
       JSON.stringify({ticketId:input.ticketId,tripId:input.tripId,agencyUid:input.agencyUid,passengerUid:input.passengerUid})],
    );
    if(busInsert.affectedRows===0)throw new Error('BUS_SETTLEMENT_IDEMPOTENCY_CONFLICT');
    for (const leg of legs) {
      const before = BigInt(leg.account.balance_minor);
      const after = before + BigInt(leg.amount) * (leg.direction === 'credit' ? 1n : -1n);
      await connection.execute(
        `INSERT INTO ledger_entries
         (transaction_id,account_id,direction,amount_minor,balance_after_minor,currency,entry_type,reference,metadata)
         VALUES (?,?,?,?,?,'XAF',?,?,?)`,
        [ledgerId,leg.account.id,leg.direction,leg.amount,after.toString(),leg.type,input.ticketId,
         JSON.stringify({ticketId:input.ticketId,tripId:input.tripId})],
      );
      await connection.execute('UPDATE ledger_accounts SET balance_minor = ? WHERE id = ?', [after.toString(),leg.account.id]);
      if (leg.account.kind === 'user_wallet' || leg.account.kind === 'agency_wallet') {
        await connection.execute('UPDATE wallets SET available_balance_minor = ? WHERE uid = ?', [after.toString(),leg.account.owner_uid]);
        if (leg.account.kind === 'agency_wallet' && leg.direction === 'credit') {
          await connection.execute('UPDATE wallets SET total_earned_minor = total_earned_minor + ? WHERE uid = ?', [leg.amount,leg.account.owner_uid]);
        }
      }
    }
    const settlementId = randomUUID();
    await connection.execute(
      `INSERT INTO bus_ticket_settlements
       (id,ticket_id,passenger_uid,agency_uid,trip_id,currency,ticket_fare_minor,platform_fee_minor,total_paid_minor,ledger_transaction_id)
       VALUES (?,?,?,?,?,'XAF',?,?,?,?)`,
      [settlementId,input.ticketId,input.passengerUid,input.agencyUid,input.tripId,
       input.ticketFareMinor,fee,total,ledgerId],
    );
    await connection.execute(
      `INSERT INTO service_payment_links
       (uid,mission_type,mission_id,service_vertical,status,amount_minor,currency,ledger_transaction_id,idempotency_key,metadata)
       VALUES (?,'Bus',?,'bus','paid',?,'XAF',?,?,?)`,
      [input.passengerUid,input.ticketId,total,ledgerId,input.idempotencyKey,
       JSON.stringify({tripId:input.tripId,agencyUid:input.agencyUid,ticketFareMinor:input.ticketFareMinor,platformFeeMinor:fee})],
    );
    await connection.execute(
      `INSERT IGNORE INTO outbox_events (event_key,event_type,aggregate_id,payload,status)
       VALUES (?,'bus.ticket.paid',?,?,'pending')`,
      [`bus-ticket-paid:${input.ticketId}`,input.ticketId,
       JSON.stringify({ticketId:input.ticketId,tripId:input.tripId,passengerUid:input.passengerUid,
         agencyUid:input.agencyUid,ticketFareMinor:input.ticketFareMinor,platformFeeMinor:fee,totalPaidMinor:total,ledgerTransactionId:ledgerId})],
    );
    return { settlementId, transactionId: ledgerId, ticketFareMinor: input.ticketFareMinor,
      platformFeeMinor: fee, totalPaidMinor: total, duplicate: false };
  });
}
