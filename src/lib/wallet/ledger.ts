/**
 * @fileOverview Firestore idempotent wallet ledger (server-only).
 *
 * Every wallet mutation (deposit, gift-card redemption, Boxo order,
 * withdrawal, P2P transfer, FX convert) MUST claim an
 * `ledger_idempotency/{idempotencyKey}` document inside the same Firestore
 * transaction that moves the money. A replay with the same key returns the
 * stored result without re-applying the balance change.
 *
 * Balance mutations land on `wallets/{uid}` (`balanceMinor` /
 * `availableBalanceMinor`, integer minor units) and append an immutable
 * entry to both `wallet_ledger/{txId}` and the legacy
 * `users/{uid}/transactions/{txId}` history collection.
 */
import { createHash, randomUUID } from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';

export type WalletMutationType =
  | 'deposit'
  | 'gift_card_redemption'
  | 'boxo_order'
  | 'withdrawal'
  | 'p2p_transfer'
  | 'fx_convert';

export interface LedgerIdempotencyClaim {
  idempotencyKey: string;
  uid: string;
  type: WalletMutationType | string;
  txId: string;
  status: string;
  amountMinor: number;
  balanceAfterMinor: number;
  availableAfterMinor: number;
  reference: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface ApplyWalletMutationInput {
  idempotencyKey: string;
  uid: string;
  type: WalletMutationType;
  direction: 'credit' | 'debit';
  amountMinor: number;
  feeMinor?: number;
  currency?: string;
  reference: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

export interface ApplyWalletMutationResult {
  applied: boolean;
  replayed: boolean;
  txId: string;
  balanceAfterMinor: number;
  availableAfterMinor: number;
  idempotencyKey: string;
}

function getDb(): Firestore {
  const db = getAdminFirestore();
  if (!db) throw new Error('Firestore not available. Check FIREBASE_SERVICE_ACCOUNT_KEY configuration.');
  return db;
}

/** Firestore doc ids cannot contain '/'; keys are otherwise used verbatim. */
export function idempotencyDocId(key: string): string {
  return key.replace(/\//g, '_').slice(0, 512);
}

export function idempotencyRef(db: Firestore, key: string) {
  return db.collection('ledger_idempotency').doc(idempotencyDocId(key));
}

export function deterministicTxId(idempotencyKey: string, uid: string): string {
  return `wl_${createHash('sha256').update(`${uid}\u0000${idempotencyKey}`).digest('hex').slice(0, 32)}`;
}

const nowIso = () => new Date().toISOString();

/** Read a claim inside a caller-owned transaction (never writes). */
export async function readIdempotencyClaim(
  tx: Transaction,
  key: string,
): Promise<LedgerIdempotencyClaim | null> {
  const db = getDb();
  const snap = await tx.get(idempotencyRef(db, key));
  if (!snap.exists) return null;
  return snap.data() as LedgerIdempotencyClaim;
}

/** Write a claim inside a caller-owned transaction. */
export function writeIdempotencyClaim(
  tx: Transaction,
  claim: LedgerIdempotencyClaim,
): void {
  const db = getDb();
  tx.set(idempotencyRef(db, claim.idempotencyKey), claim);
}

/** Non-transactional read of a prior claim (null when absent). */
export async function getIdempotencyClaim(
  key: string,
): Promise<LedgerIdempotencyClaim | null> {
  const db = getDb();
  const snap = await idempotencyRef(db, key).get();
  if (!snap.exists) return null;
  return snap.data() as LedgerIdempotencyClaim;
}

/**
 * Standalone claim used by flows whose money movement is atomic elsewhere
 * (Boxo MariaDB settlement): creates the Firestore guard/audit record once
 * and reports whether this call won the claim.
 */
export async function claimIdempotency(
  claim: {
    idempotencyKey: string;
    uid: string;
    type: string;
    txId: string;
    status: string;
    amountMinor: number;
    balanceAfterMinor: number;
    availableAfterMinor: number;
    reference: string;
    createdAt?: string;
    [key: string]: unknown;
  },
): Promise<{ claimed: boolean; existing: LedgerIdempotencyClaim | null }> {
  const db = getDb();
  const ref = idempotencyRef(db, claim.idempotencyKey);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      return { claimed: false, existing: snap.data() as LedgerIdempotencyClaim };
    }
    const full: LedgerIdempotencyClaim = { ...claim, createdAt: claim.createdAt ?? nowIso() };
    tx.set(ref, full);
    return { claimed: true, existing: full };
  });
}

/**
 * Apply a single-wallet credit/debit exactly once per idempotencyKey.
 * Throws WALLET_NOT_FOUND / WALLET_NOT_ACTIVE / INSUFFICIENT_FUNDS.
 */
export async function applyWalletMutation(
  input: ApplyWalletMutationInput,
): Promise<ApplyWalletMutationResult> {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor < 0) {
    throw new Error('INVALID_AMOUNT: amountMinor must be a non-negative integer (minor units).');
  }
  if (input.direction === 'debit' && input.amountMinor <= 0) {
    throw new Error('INVALID_AMOUNT: debit amountMinor must be positive.');
  }
  const db = getDb();
  const key = input.idempotencyKey;
  const txId = deterministicTxId(key, input.uid);
  const currency = (input.currency ?? 'XAF').toUpperCase();
  const feeMinor = input.feeMinor ?? 0;
  const at = nowIso();

  return db.runTransaction(async (tx) => {
    const claimRef = idempotencyRef(db, key);
    const claimSnap = await tx.get(claimRef);
    if (claimSnap.exists) {
      const prior = claimSnap.data() as LedgerIdempotencyClaim;
      return {
        applied: false,
        replayed: true,
        txId: prior.txId,
        balanceAfterMinor: prior.balanceAfterMinor,
        availableAfterMinor: prior.availableAfterMinor,
        idempotencyKey: key,
      };
    }

    const walletRef = db.collection('wallets').doc(input.uid);
    const walletSnap = await tx.get(walletRef);
    if (!walletSnap.exists) throw new Error('WALLET_NOT_FOUND');
    const wallet = walletSnap.data() as Record<string, unknown>;
    const status = typeof wallet.status === 'string' ? wallet.status : 'active';
    if (status === 'closed') throw new Error('WALLET_NOT_ACTIVE');
    if (input.direction === 'debit' && status !== 'active') throw new Error('WALLET_NOT_ACTIVE');

    const balanceMinor = Number(wallet.balanceMinor ?? wallet.balance ?? 0);
    const availableMinor = Number(wallet.availableBalanceMinor ?? balanceMinor);
    const delta = input.direction === 'credit' ? input.amountMinor : -input.amountMinor;
    if (input.direction === 'debit' && availableMinor < input.amountMinor) {
      throw new Error('INSUFFICIENT_FUNDS');
    }
    const balanceAfterMinor = balanceMinor + delta;
    const availableAfterMinor = availableMinor + delta;

    tx.update(walletRef, {
      balanceMinor: balanceAfterMinor,
      availableBalanceMinor: availableAfterMinor,
      lastTransactionAt: at,
      updatedAt: at,
    });

    const entry: Record<string, unknown> = {
      id: txId,
      uid: input.uid,
      type: input.type,
      direction: input.direction,
      status: 'completed',
      currency,
      amountMinor: input.amountMinor,
      feeMinor,
      netAmountMinor: input.direction === 'credit' ? input.amountMinor - feeMinor : input.amountMinor,
      balanceAfterMinor,
      availableAfterMinor,
      reference: input.reference,
      idempotencyKey: key,
      description: input.description ?? input.type,
      metadata: input.metadata ?? {},
      createdAt: at,
      completedAt: at,
      updatedAt: at,
    };
    tx.set(db.collection('wallet_ledger').doc(txId), entry);
    tx.set(db.collection('users').doc(input.uid).collection('transactions').doc(txId), entry);

    const claim: LedgerIdempotencyClaim = {
      idempotencyKey: key,
      uid: input.uid,
      type: input.type,
      txId,
      status: 'completed',
      amountMinor: input.amountMinor,
      balanceAfterMinor,
      availableAfterMinor,
      reference: input.reference,
      createdAt: at,
    };
    tx.set(claimRef, claim);

    return {
      applied: true,
      replayed: false,
      txId,
      balanceAfterMinor,
      availableAfterMinor,
      idempotencyKey: key,
    };
  });
}

/** Generate a random fallback idempotency key (callers should pass stable keys). */
export function newIdempotencyKey(prefix: string): string {
  return `${prefix}_${randomUUID()}`;
}
