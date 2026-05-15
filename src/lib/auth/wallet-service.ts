/**
 * @fileOverview EataLyft — Wallet Creation Service
 *
 * Every new user gets a single wallet entry in the central `wallets` collection.
 * Wallets are linked ONLY by uid + role — never duplicated per collection.
 *
 * Schema (Wallet doc keyed by uid):
 *   { walletId, uid, role, balance: 0, currency: 'XAF', lastUpdated }
 */

import { FieldValue } from 'firebase-admin/firestore';
import { COLLECTIONS } from './collections';
import type { UserRole, Wallet } from './types';

async function db() {
  const { getAdminFirestore } = await import('@/lib/firebase-admin');
  return getAdminFirestore();
}

// ─── Create ───────────────────────────────────────────────────────────────────

/**
 * Create a zero-balance wallet for a new user.
 * Safe to call multiple times — uses `{ merge: true }` to avoid overwriting
 * an existing balance (e.g. if re-registration occurs for the same uid).
 */
export async function createWallet(uid: string, role: UserRole): Promise<void> {
  const firestore = await db();
  if (!firestore) return;
  const walletRef = firestore.collection(COLLECTIONS.WALLETS).doc(uid);

  const snap = await walletRef.get();
  if (snap.exists) return; // Wallet already exists — do not overwrite balance

  const wallet: Omit<Wallet, 'lastUpdated'> & { lastUpdated: any } = {
    walletId:    uid,
    uid,
    role,
    balance:     0,
    currency:    'XAF',
    lastUpdated: FieldValue.serverTimestamp(),
  };

  await walletRef.set(wallet);
}

// ─── Read ─────────────────────────────────────────────────────────────────────

/** Fetch a user's wallet. Returns null if not found. */
export async function getWallet(uid: string): Promise<Wallet | null> {
  const firestore = await db();
  if (!firestore) return null;
  const snap = await firestore.collection(COLLECTIONS.WALLETS).doc(uid).get();
  if (!snap.exists) return null;
  return snap.data() as Wallet;
}

/** Fetch wallet balance only. Returns 0 if wallet doesn't exist. */
export async function getBalance(uid: string): Promise<number> {
  const wallet = await getWallet(uid);
  return wallet?.balance ?? 0;
}

// ─── Credit / Debit (thin wrappers — full logic lives in /api/wallet routes) ──

/**
 * Atomically credit a wallet balance and append a transaction record.
 * Prefer calling `/api/wallet/credit` from client code for notifications.
 */
export async function creditWallet(
  uid: string,
  amount: number,
  ref: string,
  description?: string
): Promise<number> {
  const firestore = await db();
  if (!firestore) return 0;
  const walletRef = firestore.collection(COLLECTIONS.WALLETS).doc(uid);
  let newBalance = 0;

  await firestore.runTransaction(async (tx) => {
    const snap = await tx.get(walletRef);
    const current = (snap.data()?.balance as number) ?? 0;
    newBalance = current + amount;
    tx.set(
      walletRef,
      { balance: FieldValue.increment(amount), lastUpdated: FieldValue.serverTimestamp() },
      { merge: true }
    );
    const txRef = firestore.collection(COLLECTIONS.TRANSACTIONS).doc();
    tx.set(txRef, {
      userId:      uid,
      type:        'wallet_credit',
      amount,
      newBalance,
      currency:    'XAF',
      ref,
      description: description ?? 'EataPay credit',
      status:      'completed',
      createdAt:   FieldValue.serverTimestamp(),
    });
  });

  return newBalance;
}
