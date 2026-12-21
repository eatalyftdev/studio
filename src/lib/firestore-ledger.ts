/**
 * @fileOverview Firestore-based Ledger Service
 * 
 * Replaces mariadb-ledger.ts with pure Firestore implementation.
 * All balance operations use atomic Firestore transactions for safety.
 * 
 * Collections:
 * - wallets/{uid}: User wallet with balance, currency, status
 * - users/{uid}/transactions/{txId}: Immutable transaction ledger
 * - users/{uid}/subwallets/{currency}: Multi-currency sub-wallets
 * - users/{uid}/notifications/{notifId}: User notifications
 * - maviance_transactions/{ptn}: Maviance transaction records
 */

import { getAdminFirestore } from './firebase-admin';
import type { Transaction as FirestoreTransaction } from 'firebase-admin/firestore';
import crypto from 'crypto';
import {
  applyWalletMutation,
  readIdempotencyClaim,
  writeIdempotencyClaim,
  type LedgerIdempotencyClaim,
} from './wallet/ledger';

export type CurrencyCode = 'XAF' | 'USD' | 'EUR' | 'NGN';
export type TransactionType = 
  | 'credit' | 'debit'
  | 'maviance_deposit' | 'maviance_withdrawal'
  | 'p2p_transfer_in' | 'p2p_transfer_out'
  | 'fx_conversion_in' | 'fx_conversion_out'
  | 'bus_booking' | 'bus_refund'
  | 'boxo_service' | 'boxo_redemption'
  | 'promo_bonus' | 'promo_referral'
  | 'fee' | 'refund' | 'reversal';

export type TransactionStatus = 'pending' | 'completed' | 'failed' | 'cancelled' | 'reversed';

export interface LedgerTransaction {
  id: string;
  uid: string;
  type: TransactionType;
  status: TransactionStatus;
  currency: string;
  amountMinor: number;        // Amount in minor units (cents)
  feeMinor: number;           // Fee in minor units
  netAmountMinor: number;     // Net amount after fees
  description: string;
  reference: string;          // External reference (PTN, booking ID, etc.)
  entryType: string;          // Entry type for categorization
  metadata?: Record<string, unknown>;
  createdAt: FirestoreTimestamp;
  completedAt?: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
}

export interface WalletData {
  uid: string;
  walletId: string;           // WLT-EL-XXXXXX
  balanceMinor: number;       // Total balance in minor units
  currency: string;           // Base currency (XAF)
  availableBalanceMinor: number; // Available for withdrawal
  pendingMinor: number;       // Pending transactions
  totalEarnedMinor: number;   // Lifetime earnings
  status: 'active' | 'frozen' | 'closed';
  kycStatus: 'pending' | 'verified' | 'rejected';
  kycTier: 'basic' | 'verified' | 'premium';
  limits: {
    singleTransactionMinor: number;
    dailyMinor: number;
    monthlyMinor: number;
  };
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
  lastTransactionAt?: FirestoreTimestamp;
}

export interface SubWalletData {
  uid: string;
  currency: string;
  balanceMinor: number;
  availableBalanceMinor: number;
  pendingMinor: number;
  updatedAt: FirestoreTimestamp;
}

export interface NotificationData {
  id: string;
  uid: string;
  type: 'success' | 'error' | 'warning' | 'info' | 'action_required';
  title: string;
  message: string;
  category: 'payment' | 'transfer' | 'withdrawal' | 'fx' | 'bus' | 'boxo' | 'security' | 'promo' | 'system';
  actionUrl?: string;
  actionLabel?: string;
  read: boolean;
  archived: boolean;
  metadata?: Record<string, unknown>;
  createdAt: FirestoreTimestamp;
  readAt?: FirestoreTimestamp;
}

export interface MavianceTransactionRecord {
  ptn: string;                    // Smobilpay Payment Transaction Number
  transactionId: string;          // Internal transaction ID
  uid: string;
  direction: 'deposit' | 'withdrawal';
  operator: string;               // MTN, ORANGE, MOOV, etc.
  country: string;                // Country code (CM)
  amountMinor: number;
  feeMinor: number;
  netAmountMinor: number;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired';
  phone: string;                  // Normalized phone (+237XXXXXXXXX)
  operatorName: string;           // MTN MoMo, Orange Money, etc.
  operatorCode: string;           // MTN, ORANGE, MOOV, etc.
  countryCode: string;            // CM
  phoneDigits: string;            // 9-digit phone without +237
  statusHistory: Array<{
    status: string;
    timestamp: FirestoreTimestamp;
    source: 'api' | 'webhook' | 'polling';
  }>;
  smobilpayResponse?: Record<string, unknown>;
  createdAt: FirestoreTimestamp;
  updatedAt: FirestoreTimestamp;
  completedAt?: FirestoreTimestamp;
}

type FirestoreTimestamp = {
  _seconds: number;
  _nanoseconds: number;
};

/**
 * Convert Firestore Timestamp to ISO string
 */
export function timestampToISO(ts: FirestoreTimestamp): string {
  return new Date(ts._seconds * 1000 + ts._nanoseconds / 1e6).toISOString();
}

/**
 * Convert ISO string to Firestore timestamp format
 */
export function isoToTimestamp(iso: string): { _seconds: number; _nanoseconds: number } {
  const date = new Date(iso);
  return {
    _seconds: Math.floor(date.getTime() / 1000),
    _nanoseconds: (date.getTime() % 1000) * 1e6,
  };
}

/**
 * Get current Firestore timestamp
 */
export function nowTimestamp(): FirestoreTimestamp {
  const now = Date.now();
  return {
    _seconds: Math.floor(now / 1000),
    _nanoseconds: (now % 1000) * 1e6,
  };
}

/**
 * Get Firestore instance with error handling
 */
function getDb() {
  const db = getAdminFirestore();
  if (!db) {
    throw new Error('Firestore not available. Check FIREBASE_SERVICE_ACCOUNT_KEY configuration.');
  }
  return db;
}

/**
 * Generate unique wallet ID: WLT-EL-XXXXXX
 */
export function generateWalletId(uid: string): string {
  const shortUid = uid.slice(0, 6).toUpperCase();
  return `WLT-EL-${shortUid}`;
}

/**
 * Generate unique transaction ID
 */
export function generateTransactionId(): string {
  return `TXN-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

/**
 * Generate unique notification ID
 */
export function generateNotificationId(): string {
  return `NOTIF-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

/**
 * Get wallet document reference
 */
function walletRef(uid: string) {
  return getDb().collection('wallets').doc(uid);
}

/**
 * Get user transactions collection reference
 */
function userTransactionsRef(uid: string) {
  return getDb().collection('users').doc(uid).collection('transactions');
}

/**
 * Get user subwallets collection reference
 */
function userSubwalletsRef(uid: string) {
  return getDb().collection('users').doc(uid).collection('subwallets');
}

/**
 * Get user notifications collection reference
 */
function userNotificationsRef(uid: string) {
  return getDb().collection('users').doc(uid).collection('notifications');
}

/**
 * Get Maviance transactions collection reference
 */
function mavianceTransactionsRef() {
  return getDb().collection('maviance_transactions');
}

/**
 * Get wallet document
 */
export async function getWallet(uid: string): Promise<WalletData | null> {
  const doc = await walletRef(uid).get();
  if (!doc.exists) return null;
  return doc.data() as WalletData;
}

/**
 * Get wallet balance (convenience function)
 */
export async function getWalletBalance(uid: string): Promise<number> {
  const wallet = await getWallet(uid);
  return wallet?.balanceMinor ?? 0;
}

/**
 * Get user transactions with pagination
 */
export async function getUserTransactions(
  uid: string,
  options: { limit?: number; offset?: number; type?: string; status?: string } = {}
): Promise<{ transactions: LedgerTransaction[]; total: number }> {
  let query = userTransactionsRef(uid).orderBy('createdAt', 'desc');
  
  if (options.type) {
    query = query.where('type', '==', options.type);
  }
  if (options.status) {
    query = query.where('status', '==', options.status);
  }
  
  const snapshot = await query.limit(options.limit || 50).get();
  const transactions = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  })) as LedgerTransaction[];
  
  // Get total count (simplified - in production use a counter document)
  const totalSnapshot = await userTransactionsRef(uid).count().get();
  const total = totalSnapshot.data().count;
  
  return { transactions, total };
}

/**
 * Get user sub-wallets
 */
export async function getUserSubwallets(uid: string): Promise<SubWalletData[]> {
  const snapshot = await userSubwalletsRef(uid).get();
  return snapshot.docs.map(doc => ({ ...doc.data() })) as SubWalletData[];
}

/**
 * Get or create user sub-wallet for currency
 */
export async function getOrCreateSubwallet(uid: string, currency: string): Promise<SubWalletData> {
  const ref = userSubwalletsRef(uid).doc(currency);
  const doc = await ref.get();
  
  if (doc.exists) {
    return doc.data() as SubWalletData;
  }
  
  // Create new sub-wallet with zero balance
  const newSubwallet: SubWalletData = {
    uid,
    currency,
    balanceMinor: 0,
    availableBalanceMinor: 0,
    pendingMinor: 0,
    updatedAt: nowTimestamp(),
  };
  
  await ref.set(newSubwallet);
  return newSubwallet;
}

/**
 * Get wallet with sub-wallets
 */
export async function getWalletWithSubwallets(uid: string): Promise<{ wallet: WalletData | null; subwallets: SubWalletData[] }> {
  const [wallet, subwallets] = await Promise.all([
    getWallet(uid),
    getUserSubwallets(uid),
  ]);
  return { wallet, subwallets };
}

/**
 * Create a notification for user
 */
export async function createNotification(
  uid: string,
  notification: Omit<NotificationData, 'id' | 'createdAt' | 'read' | 'archived' | 'readAt'>
): Promise<string> {
  const id = generateNotificationId();
  const notificationData: NotificationData = {
    ...notification,
    id,
    read: false,
    archived: false,
    createdAt: nowTimestamp(),
  };
  
  await userNotificationsRef(uid).doc(id).set(notificationData);
  return id;
}

/**
 * Get user notifications
 */
export async function getUserNotifications(
  uid: string,
  options: { limit?: number; unreadOnly?: boolean; category?: string } = {}
): Promise<NotificationData[]> {
  let query = userNotificationsRef(uid).orderBy('createdAt', 'desc');
  
  if (options.unreadOnly) {
    query = query.where('read', '==', false);
  }
  if (options.category) {
    query = query.where('category', '==', options.category);
  }
  
  const snapshot = await query.limit(options.limit || 50).get();
  return snapshot.docs.map(doc => doc.data() as NotificationData);
}

/**
 * Mark notification as read
 */
export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  await userNotificationsRef(uid).doc(notificationId).update({
    read: true,
    readAt: nowTimestamp(),
  });
}

/**
 * Archive notification
 */
export async function archiveNotification(uid: string, notificationId: string): Promise<void> {
  await userNotificationsRef(uid).doc(notificationId).update({
    archived: true,
  });
}

/**
 * Atomic wallet credit (deposit)
 */
export async function creditWallet(
  uid: string,
  amountMinor: number,
  transaction: Omit<LedgerTransaction, 'id' | 'createdAt' | 'updatedAt'> & { reference: string }
): Promise<{ wallet: WalletData; transaction: string }> {
  const key = typeof transaction.metadata?.idempotencyKey === 'string'
    ? transaction.metadata.idempotencyKey
    : `deposit_${transaction.reference}`;
  const result = await applyWalletMutation({
    idempotencyKey: key,
    uid,
    type: 'deposit',
    direction: 'credit',
    amountMinor,
    feeMinor: transaction.feeMinor ?? 0,
    currency: transaction.currency || 'XAF',
    reference: transaction.reference,
    description: transaction.description,
    metadata: transaction.metadata,
  });
  const wallet = await getWallet(uid);
  if (!wallet) throw new Error('Wallet not found');
  return { wallet, transaction: result.txId };
}

/**
 * Atomic wallet debit (withdrawal/transfer)
 */
export async function debitWallet(
  uid: string,
  amountMinor: number,
  transaction: Omit<LedgerTransaction, 'id' | 'createdAt' | 'updatedAt'> & { reference: string }
): Promise<{ wallet: WalletData; transaction: string }> {
  const key = typeof transaction.metadata?.idempotencyKey === 'string'
    ? transaction.metadata.idempotencyKey
    : `withdrawal_${transaction.reference}`;
  const result = await applyWalletMutation({
    idempotencyKey: key,
    uid,
    type: 'withdrawal',
    direction: 'debit',
    amountMinor,
    feeMinor: transaction.feeMinor ?? 0,
    currency: transaction.currency || 'XAF',
    reference: transaction.reference,
    description: transaction.description,
    metadata: transaction.metadata,
  });
  const wallet = await getWallet(uid);
  if (!wallet) throw new Error('Wallet not found');
  return { wallet, transaction: result.txId };
}

/**
 * P2P Transfer between users (atomic)
 */
export async function p2pTransfer(
  fromUid: string,
  toUid: string,
  amountMinor: number,
  feeAmount: number,
  note: string,
  idempotencyKey?: string
): Promise<{ fromTxn: LedgerTransaction; toTxn: LedgerTransaction }> {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error('INVALID_AMOUNT');
  if (!Number.isSafeInteger(feeAmount) || feeAmount < 0) throw new Error('INVALID_FEE');
  if (fromUid === toUid) throw new Error('SELF_TRANSFER_NOT_ALLOWED');

  const claimKey = idempotencyKey ?? `p2p_transfer_${fromUid}_${toUid}_${amountMinor}_${generateTransactionId()}`;
  const db = getDb();
  const fromWalletRef = walletRef(fromUid);
  const toWalletRef = walletRef(toUid);
  const fromTxnId = generateTransactionId();
  const toTxnId = generateTransactionId();
  const reference = `P2P-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
  const at = nowTimestamp();
  const debitTotal = amountMinor + feeAmount;

  return db.runTransaction(async (txn) => {
    const priorClaim = await readIdempotencyClaim(txn, claimKey);
    if (priorClaim) {
      const priorFromTxn = priorClaim.fromTxn as LedgerTransaction | undefined;
      const priorRecipientUid = priorFromTxn?.metadata?.recipientUid;
      if (
        priorClaim.uid !== fromUid ||
        Number(priorClaim.amountMinor) !== amountMinor ||
        priorRecipientUid !== toUid ||
        !priorClaim.toTxn
      ) {
        throw new Error('IDEMPOTENCY_KEY_CONFLICT');
      }
      return {
        fromTxn: priorFromTxn as LedgerTransaction,
        toTxn: priorClaim.toTxn as LedgerTransaction,
      };
    }

    const financeConfigRef = db.collection('platform_config').doc('finance');
    const [fromWalletDoc, toWalletDoc, financeConfigDoc] = await Promise.all([
      txn.get(fromWalletRef),
      txn.get(toWalletRef),
      feeAmount > 0 ? txn.get(financeConfigRef) : Promise.resolve(null),
    ]);
    if (!fromWalletDoc.exists || !toWalletDoc.exists) throw new Error('WALLET_NOT_FOUND');
    if (feeAmount > 0 && !financeConfigDoc?.exists) throw new Error('PLATFORM_FINANCE_NOT_CONFIGURED');
    const superAdminUid = String(financeConfigDoc?.data()?.superAdminUid || '');
    const superAdminRef = feeAmount > 0 ? db.collection('wallets').doc(superAdminUid) : null;
    const superAdminRoleRef = feeAmount > 0 ? db.collection('admins').doc(superAdminUid) : null;
    const [superAdminDoc, superAdminRoleDoc] = feeAmount > 0
      ? await Promise.all([txn.get(superAdminRef!), txn.get(superAdminRoleRef!)])
      : [null, null];
    if (feeAmount > 0 && (!superAdminUid || !superAdminDoc?.exists || !superAdminRoleDoc?.exists ||
      !['super_admin','superadmin'].includes(String(superAdminRoleDoc.data()?.role)))) {
      throw new Error('SUPER_ADMIN_WALLET_INVALID');
    }

    const fromWallet = fromWalletDoc.data() as WalletData;
    const toWallet = toWalletDoc.data() as WalletData;
    const superAdminWallet = superAdminDoc?.data() as Record<string, unknown> | undefined;
    const fromBalance = Number(fromWallet.balanceMinor ?? 0);
    const fromAvailable = Number(fromWallet.availableBalanceMinor ?? fromBalance);
    const toBalance = Number(toWallet.balanceMinor ?? 0);
    const toAvailable = Number(toWallet.availableBalanceMinor ?? toBalance);

    if (fromWallet.status && fromWallet.status !== 'active') throw new Error('WALLET_NOT_ACTIVE');
    if (toWallet.status && toWallet.status !== 'active') throw new Error('RECIPIENT_WALLET_NOT_ACTIVE');
    if (fromAvailable < debitTotal) throw new Error('INSUFFICIENT_FUNDS');

    txn.update(fromWalletRef, {
      balanceMinor: fromBalance - debitTotal,
      availableBalanceMinor: fromAvailable - debitTotal,
      lastTransactionAt: at,
      updatedAt: at,
    });
    txn.update(toWalletRef, {
      balanceMinor: toBalance + amountMinor,
      availableBalanceMinor: toAvailable + amountMinor,
      lastTransactionAt: at,
      updatedAt: at,
    });
    if (feeAmount > 0 && superAdminRef && superAdminWallet) {
      const treasuryBalance = Number(superAdminWallet.balanceMinor ?? 0);
      const treasuryAvailable = Number(superAdminWallet.availableBalanceMinor ?? treasuryBalance);
      if (![treasuryBalance, treasuryAvailable].every(Number.isSafeInteger)) throw new Error('INVALID_SUPER_ADMIN_BALANCE');
      txn.update(superAdminRef, { balanceMinor: treasuryBalance + feeAmount, availableBalanceMinor: treasuryAvailable + feeAmount, totalEarnedMinor: Number(superAdminWallet.totalEarnedMinor ?? 0) + feeAmount, updatedAt: at });
      txn.set(db.collection('wallet_ledger').doc(`fee_${fromTxnId}`), {
        id: `fee_${fromTxnId}`, uid: fromUid, type: 'p2p_transfer_fee', status: 'completed',
        currency: 'XAF', amountMinor: feeAmount, feeMinor: 0, netAmountMinor: feeAmount,
        reference, description: 'Wallet transfer service fee', createdAt: at, completedAt: at,
      });
    }

    const fromTxnData: LedgerTransaction = {
      id: fromTxnId,
      uid: fromUid,
      type: 'p2p_transfer_out',
      status: 'completed',
      currency: 'XAF',
      amountMinor,
      feeMinor: feeAmount,
      netAmountMinor: amountMinor,
      description: note?.trim() || `Transfer to ${toUid}`,
      reference,
      entryType: 'p2p_transfer_out',
      metadata: { recipientUid: toUid, idempotencyKey: claimKey },
      createdAt: at,
      completedAt: at,
      updatedAt: at,
    };
    const toTxnData: LedgerTransaction = {
      id: toTxnId,
      uid: toUid,
      type: 'p2p_transfer_in',
      status: 'completed',
      currency: 'XAF',
      amountMinor,
      feeMinor: 0,
      netAmountMinor: amountMinor,
      description: note?.trim() || `Transfer from ${fromUid}`,
      reference,
      entryType: 'p2p_transfer_in',
      metadata: { senderUid: fromUid, idempotencyKey: claimKey },
      createdAt: at,
      completedAt: at,
      updatedAt: at,
    };

    txn.set(userTransactionsRef(fromUid).doc(fromTxnId), fromTxnData);
    txn.set(userTransactionsRef(toUid).doc(toTxnId), toTxnData);
    txn.set(db.collection('wallet_ledger').doc(fromTxnId), fromTxnData);
    txn.set(db.collection('wallet_ledger').doc(toTxnId), toTxnData);

    const claim: LedgerIdempotencyClaim = {
      idempotencyKey: claimKey,
      uid: fromUid,
      type: 'p2p_transfer',
      txId: fromTxnId,
      status: 'completed',
      amountMinor: debitTotal,
      balanceAfterMinor: fromBalance - debitTotal,
      availableAfterMinor: fromAvailable - debitTotal,
      reference,
      createdAt: new Date().toISOString(),
      fromTxn: fromTxnData,
      toTxn: toTxnData,
    };
    writeIdempotencyClaim(txn, claim);
    return { fromTxn: fromTxnData, toTxn: toTxnData };
  });
}

/**
 * FX Conversion (atomic between sub-wallets)
 */
export async function fxConversion(
  uid: string,
  fromCurrency: string,
  toCurrency: string,
  fromAmountMinor: number,
  rate: number,
  feeAmount: number,
  idempotencyKey?: string
): Promise<{ fromTxn: LedgerTransaction; toTxn: LedgerTransaction }> {
  const claimKey = idempotencyKey ?? `fx_convert_${uid}_${fromCurrency}_${toCurrency}_${fromAmountMinor}_${generateTransactionId()}`;
  const db = getDb();
  const fromSubRef = userSubwalletsRef(uid).doc(fromCurrency);
  const toSubRef = userSubwalletsRef(uid).doc(toCurrency);
  const fromTxRef = userTransactionsRef(uid).doc();
  const toTxRef = userTransactionsRef(uid).doc();
  const fromTxnId = fromTxRef.id;
  const toTxnId = toTxRef.id;
  const now = nowTimestamp();
  
  const toAmountMinor = Math.round(fromAmountMinor * rate);
  const feeMinor = Math.round(fromAmountMinor * 0.01); // 1% fee
  const netToAmount = toAmountMinor - feeMinor;
  
  const result = await db.runTransaction(async (txn) => {
    const priorClaim = await readIdempotencyClaim(txn, claimKey);
    if (priorClaim) {
      return {
        fromTxn: priorClaim.fromTxn as LedgerTransaction,
        toTxn: priorClaim.toTxn as LedgerTransaction,
      };
    }
    // Read sub-wallets
    const [fromDoc, toDoc] = await Promise.all([
      txn.get(userSubwalletsRef(uid).doc(fromCurrency)),
      txn.get(userSubwalletsRef(uid).doc(toCurrency)),
    ]);
    
    const fromSub = fromDoc.data() as SubWalletData;
    const toSub = toDoc.data() as SubWalletData;
    
    // Check sufficient balance
    if (fromSub.availableBalanceMinor < fromAmountMinor) {
      throw new Error('Insufficient balance in source currency');
    }
    
    // Update balances
    txn.update(userSubwalletsRef(uid).doc(fromCurrency), {
      balanceMinor: fromSub.balanceMinor - fromAmountMinor,
      availableBalanceMinor: fromSub.availableBalanceMinor - fromAmountMinor,
      updatedAt: nowTimestamp(),
    });
    
    const toAmount = Math.round(fromAmountMinor * rate);
    txn.update(userSubwalletsRef(uid).doc(toCurrency), {
      balanceMinor: (toSub?.balanceMinor ?? 0) + toAmount,
      availableBalanceMinor: (toSub?.availableBalanceMinor ?? 0) + toAmount,
      updatedAt: nowTimestamp(),
    });
    
    // Create transactions
    const fromTxnId = generateTransactionId();
    const toTxnId = generateTransactionId();
    const now = nowTimestamp();
    
    const fromTxn: LedgerTransaction = {
      id: fromTxnId,
      uid,
      type: 'fx_conversion_out',
      status: 'completed',
      currency: fromCurrency,
      amountMinor: fromAmountMinor,
      feeMinor: Math.round(fromAmountMinor * 0.01),
      netAmountMinor: fromAmountMinor,
      description: `FX conversion ${fromCurrency} → ${toCurrency}`,
      reference: `fx-${Date.now()}`,
      entryType: 'fx_conversion_out',
      metadata: { toCurrency, rate: rate.toFixed(6) },
      createdAt: nowTimestamp(),
      completedAt: nowTimestamp(),
      updatedAt: nowTimestamp(),
    };
    
    const toTxn: LedgerTransaction = {
      id: toTxnId,
      uid,
      type: 'fx_conversion_in',
      status: 'completed',
      currency: toCurrency,
      amountMinor: Math.round(fromAmountMinor * rate),
      feeMinor: Math.round(fromAmountMinor * 0.01),
      netAmountMinor: Math.round(fromAmountMinor * rate) - Math.round(fromAmountMinor * 0.01),
      description: `FX conversion ${fromCurrency} → ${toCurrency}`,
      reference: `fx-${Date.now()}`,
      entryType: 'fx_conversion_in',
      metadata: { fromCurrency, rate: rate.toFixed(6) },
      createdAt: nowTimestamp(),
      completedAt: nowTimestamp(),
      updatedAt: nowTimestamp(),
    };
    
    txn.set(userTransactionsRef(uid).doc(fromTxnId), { ...fromTxn, id: fromTxnId, uid });
    txn.set(userTransactionsRef(uid).doc(toTxnId), { ...toTxn, id: toTxnId, uid });

    const claim: LedgerIdempotencyClaim = {
      idempotencyKey: claimKey,
      uid,
      type: 'fx_convert',
      txId: fromTxnId,
      status: 'completed',
      amountMinor: fromAmountMinor,
      balanceAfterMinor: 0,
      availableAfterMinor: 0,
      reference: `fx-${fromTxnId}`,
      createdAt: new Date().toISOString(),
      fromTxn,
      toTxn,
    };
    writeIdempotencyClaim(txn, claim);

    return { fromTxn, toTxn };
  });
  
  return result;
}

/**
 * Maviance Deposit (Cash-In) - Credit wallet after successful deposit
 */
export async function processMavianceDeposit(
  uid: string,
  mavianceRecord: {
    ptn: string;
    transactionId: string;
    uid: string;
    direction: 'deposit' | 'withdrawal';
    operator: string;
    country: string;
    amountMinor: number;
    feeMinor: number;
    netAmountMinor: number;
    status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired';
    phone: string;
    operatorName: string;
    operatorCode: string;
    countryCode: string;
    phoneDigits: string;
    statusHistory: Array<{
      status: string;
      timestamp: { _seconds: number; _nanoseconds: number };
      source: 'api' | 'webhook' | 'polling';
    }>;
    smobilpayResponse?: Record<string, unknown>;
    createdAt: { _seconds: number; _nanoseconds: number };
    updatedAt: { _seconds: number; _nanoseconds: number };
    completedAt?: { _seconds: number; _nanoseconds: number };
  }
): Promise<{ transactionId: string; ptn: string }> {
  const db = getDb();
  const txRef = userTransactionsRef(uid).doc();
  const transactionId = txRef.id;
  const now = nowTimestamp();
  
  const claimKey = `deposit_maviance_${mavianceRecord.ptn}`;
  const result = await db.runTransaction(async (txn) => {
    const priorClaim = await readIdempotencyClaim(txn, claimKey);
    if (priorClaim) {
      return { transactionId: priorClaim.txId, ptn: mavianceRecord.ptn };
    }
    const walletDoc = await txn.get(walletRef(uid));
    if (!walletDoc.exists) {
      throw new Error('Wallet not found');
    }
    
    const walletData = walletDoc.data() as { balanceMinor: number; availableBalanceMinor: number };
    
    // Update wallet
    txn.update(walletRef(uid), {
      balanceMinor: walletData.balanceMinor + mavianceRecord.amountMinor,
      availableBalanceMinor: walletData.availableBalanceMinor + mavianceRecord.amountMinor,
      lastTransactionAt: nowTimestamp(),
      updatedAt: nowTimestamp(),
    });
    
    // Create transaction record
    const txnData = {
      id: transactionId,
      uid,
      type: 'maviance_deposit',
      status: 'completed',
      currency: 'XAF',
      amountMinor: mavianceRecord.amountMinor,
      feeMinor: 0,
      netAmountMinor: mavianceRecord.amountMinor,
      description: `Maviance deposit`,
      reference: `maviance-${Date.now()}`,
      entryType: 'maviance_deposit',
      metadata: {},
      createdAt: nowTimestamp(),
      completedAt: nowTimestamp(),
      updatedAt: nowTimestamp(),
    };
    
    txn.set(userTransactionsRef(uid).doc(transactionId), {
      ...txnData,
      id: transactionId,
      uid,
    });

    const claim: LedgerIdempotencyClaim = {
      idempotencyKey: claimKey,
      uid,
      type: 'deposit',
      txId: transactionId,
      status: 'completed',
      amountMinor: mavianceRecord.amountMinor,
      balanceAfterMinor: walletData.balanceMinor + mavianceRecord.amountMinor,
      availableAfterMinor: walletData.availableBalanceMinor + mavianceRecord.amountMinor,
      reference: mavianceRecord.ptn,
      createdAt: new Date().toISOString(),
    };
    writeIdempotencyClaim(txn, claim);

    return { transactionId, ptn: mavianceRecord.ptn };
  });
  return result;
}

/**
 * Maviance Withdrawal (Cash-Out) - Debit wallet
 */
export async function processMavianceWithdrawal(
  uid: string,
  amountMinor: number,
  feeMinor: number,
  netAmountMinor: number,
  ptn: string,
  operator: string,
  operatorName: string,
  requestId?: string
): Promise<string> {
  const db = getDb();
  const walletDocRef = walletRef(uid);
  const txRef = userTransactionsRef(uid).doc();
  const transactionId = txRef.id;

  // Canonical withdrawal guard key: withdraw_{requestId} (falls back to the
  // provider transaction ref when the caller has no client request id).
  const claimKey = `withdraw_${requestId?.trim() || ptn}`;
  const result = await db.runTransaction(async (txn) => {
    const priorClaim = await readIdempotencyClaim(txn, claimKey);
    if (priorClaim) return priorClaim.txId;
    const walletDoc = await txn.get(walletDocRef);
    if (!walletDoc.exists) {
      throw new Error('Wallet not found');
    }
    const walletData = walletDoc.data() as { balanceMinor: number; availableBalanceMinor: number };
    if (walletData.availableBalanceMinor < amountMinor) {
      throw new Error('Insufficient balance');
    }

    txn.update(walletDocRef, {
      balanceMinor: walletData.balanceMinor - amountMinor,
      availableBalanceMinor: walletData.availableBalanceMinor - amountMinor,
      lastTransactionAt: nowTimestamp(),
      updatedAt: nowTimestamp(),
    });

    const txnData = {
      id: transactionId,
      uid,
      type: 'maviance_withdrawal' as const,
      status: 'completed' as const,
      currency: 'XAF',
      amountMinor,
      feeMinor,
      netAmountMinor,
      description: `Maviance withdrawal`,
      reference: ptn,
      entryType: 'maviance_withdrawal',
      metadata: { operator, operatorName },
      createdAt: nowTimestamp(),
      completedAt: nowTimestamp(),
      updatedAt: nowTimestamp(),
    };

    txn.set(userTransactionsRef(uid).doc(transactionId), txnData);

    const claim: LedgerIdempotencyClaim = {
      idempotencyKey: claimKey,
      uid,
      type: 'withdrawal',
      txId: transactionId,
      status: 'completed',
      amountMinor,
      balanceAfterMinor: walletData.balanceMinor - amountMinor,
      availableAfterMinor: walletData.availableBalanceMinor - amountMinor,
      reference: ptn,
      createdAt: new Date().toISOString(),
    };
    writeIdempotencyClaim(txn, claim);

    return transactionId;
  });

  return result;
}
