/**
 * EataLyft wallet repository — MariaDB is the authoritative balance store.
 * All balance mutations must be posted through the immutable double-entry ledger.
 */
import type { RowDataPacket } from 'mysql2/promise';
import type { UserRole, Wallet } from './types';
import { dbQuery, dbExecute } from '@/lib/db/mysql';
import { recordLedgerTransaction } from '@/lib/payments/ledger';

export async function createWallet(uid: string, role: UserRole): Promise<void> {
  const users = await dbQuery<RowDataPacket[]>('SELECT uid FROM users WHERE uid=? LIMIT 1',[uid]);
  if (!users.length) throw new Error('USER_PROFILE_REQUIRED_BEFORE_WALLET');
  await dbExecute(
    `INSERT IGNORE INTO wallets (uid,currency,available_balance_minor,total_earned_minor,status)
     VALUES (?,'XAF',0,0,'active')`,[uid],
  );
  const kind = role === 'agency' ? 'agency_wallet' : 'user_wallet';
  await dbExecute(
    `INSERT IGNORE INTO ledger_accounts (owner_uid,kind,currency,balance_minor,status)
     VALUES (?,?,'XAF',0,'active')`,[uid,kind],
  );
}

export async function getWallet(uid: string): Promise<Wallet | null> {
  const rows = await dbQuery<(RowDataPacket & {
    uid:string; currency:string; available_balance_minor:string|number;
    total_earned_minor:string|number; status:string; updated_at:Date; role_slug:string;
  })[]>(
    `SELECT w.uid,w.currency,w.available_balance_minor,w.total_earned_minor,w.status,w.updated_at,
      COALESCE((SELECT r.slug FROM user_roles ur JOIN roles r ON r.id=ur.role_id
        WHERE ur.uid=w.uid AND ur.status='active' ORDER BY ur.is_primary DESC LIMIT 1),'rider') AS role_slug
     FROM wallets w WHERE w.uid=? LIMIT 1`,
    [uid],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    walletId: row.uid,
    uid: row.uid,
    role: row.role_slug as UserRole,
    balance: Number(row.available_balance_minor) / 100,
    currency: row.currency,
    lastUpdated: row.updated_at,
  } as Wallet;
}

export async function getBalance(uid: string): Promise<number> {
  const rows = await dbQuery<RowDataPacket[]>(
    `SELECT balance_minor FROM ledger_accounts
     WHERE owner_uid=? AND kind IN ('user_wallet','agency_wallet') AND currency='XAF' AND status='active'
     LIMIT 1`,[uid],
  );
  return rows[0] ? Number(rows[0].balance_minor) / 100 : 0;
}

export async function creditWallet(uid: string, amount: number, ref: string, description?: string): Promise<number> {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('INVALID_WALLET_CREDIT_AMOUNT');
  const amountMinor = Math.round(amount * 100);
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error('INVALID_WALLET_CREDIT_AMOUNT');
  await recordLedgerTransaction({
    walletId: uid,
    transaction_type: 'credit',
    amount_minor: amountMinor,
    before_balance_minor: 0,
    after_balance_minor: 0,
    currency: 'XAF',
    reference: ref,
    paymentIntentId: `wallet-credit:${ref}`,
    metadata: { description: description ?? 'EataPay credit', source: 'wallet-service' },
  });
  return await getBalance(uid);
}
