/**
 * PayCore role earnings — one MariaDB ledger posting per source reference.
 * The unique idempotency key prevents a completed booking from paying twice.
 */
import { createHash } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery, dbExecute } from '@/lib/db/mysql';
import { recordLedgerTransaction } from '@/lib/payments/ledger';

export async function recordRoleEarnings(
  userId: string,
  role: string,
  amount: number,
  reference: string,
  service: string,
  metadata?: Record<string, unknown>,
) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('INVALID_EARNINGS_AMOUNT_MINOR');
  const intentReference = `EL-PAY-${reference}`;
  const hash = createHash('sha256').update(`eatalyft-role-earnings:${reference}`).digest('hex').slice(0,32);
  const intentId = `${hash.slice(0,8)}-${hash.slice(8,12)}-4${hash.slice(13,16)}-a${hash.slice(17,20)}-${hash.slice(20,32)}`;

  // Intent is an operational tracking record; the ledger + wallet movement
  // itself is atomic. A retry reuses the same intent and idempotency key.
  await dbExecute(
    `INSERT INTO payment_intents
      (id,uid,reference,provider,provider_service,status,currency,amount_minor,fee_minor,gross_amount_minor,external_reference,metadata)
     VALUES (?,?,?,'internal','role-earnings','succeeded','XAF',?,0,?,?,?)
     ON DUPLICATE KEY UPDATE reference=VALUES(reference)`,
    [intentId,userId,intentReference,amount,amount,intentReference,
     JSON.stringify({role,service,earningsType:'role_earnings',sourceReference:reference,...metadata})],
  );
  const intentRows = await dbQuery<(RowDataPacket & {uid:string;amount_minor:string|number})[]>(
    'SELECT uid,amount_minor FROM payment_intents WHERE reference=? LIMIT 1',[intentReference],
  );
  if (!intentRows[0] || intentRows[0].uid !== userId || Number(intentRows[0].amount_minor) !== amount) {
    throw new Error('ROLE_EARNINGS_REFERENCE_CONFLICT');
  }

  const ledgerTransaction = await recordLedgerTransaction({
    walletId:userId,
    transaction_type:'credit',
    amount_minor:amount,
    before_balance_minor:0,
    after_balance_minor:0,
    currency:'XAF',
    reference,
    paymentIntentId:intentId,
    metadata:{role,service,earningsType:'role_earnings',sourceReference:reference,...metadata},
  });
  return ledgerTransaction;
}

export async function getRoleEarningsTotal(userId: string, role?: string) {
  const rows = await dbQuery<(RowDataPacket & {role_key:string|null;total_minor:string|number})[]>(
    `SELECT JSON_UNQUOTE(JSON_EXTRACT(e.metadata,'$.role')) AS role_key,
       COALESCE(SUM(e.amount_minor),0) AS total_minor
     FROM ledger_entries e
     INNER JOIN ledger_accounts a ON a.id=e.account_id
     WHERE a.owner_uid=? AND a.kind IN ('user_wallet','agency_wallet')
       AND e.direction='credit' AND e.entry_type='role_earnings'
       AND (? IS NULL OR JSON_UNQUOTE(JSON_EXTRACT(e.metadata,'$.role'))=?)
     GROUP BY JSON_UNQUOTE(JSON_EXTRACT(e.metadata,'$.role'))`,
    [userId,role || null,role || null],
  );
  const totals:Record<string,number>={};
  for(const row of rows) totals[row.role_key || 'unknown']=Number(row.total_minor)/100;
  return totals;
}

export async function getAllRoleEarningsTotal(userId: string) {
  const rows = await dbQuery<(RowDataPacket & {total_minor:string|number})[]>(
    `SELECT COALESCE(SUM(e.amount_minor),0) AS total_minor
     FROM ledger_entries e INNER JOIN ledger_accounts a ON a.id=e.account_id
     WHERE a.owner_uid=? AND a.kind IN ('user_wallet','agency_wallet')
       AND e.direction='credit' AND e.entry_type='role_earnings'`,
    [userId],
  );
  return Number(rows[0]?.total_minor || 0)/100;
}

export async function processCompletedBooking(
  userId:string, role:string, bookingId:string, earningsAmount:number, bookingReference:string,
) {
  return recordRoleEarnings(userId,role,earningsAmount,bookingReference,'booking',{
    bookingId,processedAt:new Date().toISOString(),
  });
}
