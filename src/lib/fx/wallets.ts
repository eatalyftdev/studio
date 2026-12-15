/**
 * EataLyft FX — Multi-Currency Wallet Library (Phase 4, server-only)
 *
 * Per-currency balances live at `wallets/{uid}/balances/{CODE}` with INTEGER
 * MINOR units (Phase 1 `WalletBalance` type). The legacy `wallets/{uid}.balance`
 * XAF-major field is untouched — reads/writes here never modify it.
 *
 * Every mutation runs as a Firestore transaction (authoritative) and mirrors
 * to Supabase `wallet_balances` / `wallet_transactions` best-effort via the
 * service role (mirror failures warn, never fail the request).
 *
 * Conversion consumes a SIGNED quote (see fx/quotes.ts): signature + expiry
 * are verified and each quoteId is single-use (Redis replay flag).
 */
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { safeGetJSON, safeSetJSON } from '@/lib/redis/helpers';
import { verifySignedQuote } from './quotes';
import { readIdempotencyClaim, writeIdempotencyClaim, type LedgerIdempotencyClaim } from '@/lib/wallet/ledger';
import type { SignedFxQuote } from './types';

export interface CurrencyBalanceView {
  currencyCode: string;
  balanceMinor: number;
  totalCreditedMinor: number;
  totalDebitedMinor: number;
  isFrozen: boolean;
}

const ZERO_VIEW = (code: string): CurrencyBalanceView => ({
  currencyCode: code,
  balanceMinor: 0,
  totalCreditedMinor: 0,
  totalDebitedMinor: 0,
  isFrozen: false,
});

const CODE_RE = /^[A-Z]{3}$/;
const usedQuoteKey = (quoteId: string) => `fx:quote:used:${quoteId}`;

function assertCode(code: string): string {
  const c = code?.toUpperCase().trim();
  if (!c || !CODE_RE.test(c)) throw new Error(`Invalid currency code: ${code}`);
  return c;
}

function assertPositiveInt(n: number, label: string): number {
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${label} must be a positive integer (minor units).`);
  return n;
}

// ── Reads ────────────────────────────────────────────────────────────────────

export async function getCurrencyBalance(uid: string, code: string): Promise<CurrencyBalanceView> {
  const c = assertCode(code);
  const db = getAdminFirestore();
  if (!db) return ZERO_VIEW(c);
  const snap = await db.collection('wallets').doc(uid).collection('balances').doc(c).get();
  if (!snap.exists) return ZERO_VIEW(c);
  const d = snap.data()!;
  return {
    currencyCode: c,
    balanceMinor: Number(d.balanceMinor ?? 0),
    totalCreditedMinor: Number(d.totalCreditedMinor ?? 0),
    totalDebitedMinor: Number(d.totalDebitedMinor ?? 0),
    isFrozen: d.isFrozen === true,
  };
}

export async function listCurrencyBalances(uid: string): Promise<CurrencyBalanceView[]> {
  const db = getAdminFirestore();
  if (!db) return [];
  const snap = await db.collection('wallets').doc(uid).collection('balances').get();
  if (snap.empty) return [];
  return snap.docs.map((d) => ({
    currencyCode: d.id,
    balanceMinor: Number(d.data().balanceMinor ?? 0),
    totalCreditedMinor: Number(d.data().totalCreditedMinor ?? 0),
    totalDebitedMinor: Number(d.data().totalDebitedMinor ?? 0),
    isFrozen: d.data().isFrozen === true,
  }));
}

// ── Supabase mirror (best-effort) ────────────────────────────────────────────

async function mirrorBalance(uid: string, view: CurrencyBalanceView): Promise<void> {
  try {
    const { error } = await supabaseAdmin.from('wallet_balances').upsert(
      {
        wallet_ref: uid,
        user_id: uid,
        currency_code: view.currencyCode,
        balance_minor: view.balanceMinor,
        total_credited_minor: view.totalCreditedMinor,
        total_debited_minor: view.totalDebitedMinor,
        is_frozen: view.isFrozen,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'wallet_ref,currency_code' },
    );
    if (error) throw new Error(error.message);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[fx-wallet] wallet_balances mirror failed:', (err as Error)?.message);
  }
}

async function mirrorTransaction(entry: Record<string, unknown>): Promise<void> {
  try {
    const { error } = await supabaseAdmin.from('wallet_transactions').insert(entry);
    if (error) throw new Error(error.message);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[fx-wallet] wallet_transactions mirror failed:', (err as Error)?.message);
  }
}

// ── Credit / debit ───────────────────────────────────────────────────────────

export interface FxMutationResult {
  currencyCode: string;
  newBalanceMinor: number;
  ref: string;
}

export async function creditCurrencyBalance(
  uid: string,
  code: string,
  amountMinor: number,
  ref: string,
  description?: string,
): Promise<FxMutationResult> {
  const c = assertCode(code);
  assertPositiveInt(amountMinor, 'amountMinor');
  const db = getAdminFirestore();
  if (!db) throw new Error('DB_OFFLINE');
  const balRef = db.collection('wallets').doc(uid).collection('balances').doc(c);

  let next = 0;
  let credited = 0;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(balRef);
    const cur = snap.exists ? Number(snap.data()?.balanceMinor ?? 0) : 0;
    if (snap.exists && snap.data()?.isFrozen === true) throw new Error('BALANCE_FROZEN');
    next = cur + amountMinor;
    credited = (snap.exists ? Number(snap.data()?.totalCreditedMinor ?? 0) : 0) + amountMinor;
    tx.set(
      balRef,
      {
        currencyCode: c,
        balanceMinor: FieldValue.increment(amountMinor),
        totalCreditedMinor: FieldValue.increment(amountMinor),
        isFrozen: false,
        lastUpdated: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    tx.set(db.collection('transactions').doc(), {
      userId: uid,
      type: 'fx_credit',
      amountMinor,
      currencyCode: c,
      newBalanceMinor: next,
      ref,
      description: description ?? `FX credit ${c}`,
      status: 'completed',
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  const view: CurrencyBalanceView = {
    currencyCode: c,
    balanceMinor: next,
    totalCreditedMinor: credited,
    totalDebitedMinor: 0, // refreshed below only if previously tracked; mirrored totals stay monotonic
    isFrozen: false,
  };
  // Re-read totals for an accurate mirror (cheap, non-transactional).
  const fresh = await getCurrencyBalance(uid, c);
  await mirrorBalance(uid, fresh);
  await mirrorTransaction({
    user_id: uid,
    amount: amountMinor,
    type: 'credit',
    description: description ?? `FX credit ${c}`,
    reference: ref,
    service: 'fx',
    currency_code: c,
  });
  return { currencyCode: c, newBalanceMinor: view.balanceMinor, ref };
}

export async function debitCurrencyBalance(
  uid: string,
  code: string,
  amountMinor: number,
  ref: string,
  description?: string,
): Promise<FxMutationResult> {
  const c = assertCode(code);
  assertPositiveInt(amountMinor, 'amountMinor');
  const db = getAdminFirestore();
  if (!db) throw new Error('DB_OFFLINE');
  const balRef = db.collection('wallets').doc(uid).collection('balances').doc(c);

  let next = 0;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(balRef);
    const cur = snap.exists ? Number(snap.data()?.balanceMinor ?? 0) : 0;
    if (snap.exists && snap.data()?.isFrozen === true) throw new Error('BALANCE_FROZEN');
    if (cur < amountMinor) throw new Error('INSUFFICIENT_FUNDS');
    next = cur - amountMinor;
    tx.set(
      balRef,
      {
        currencyCode: c,
        balanceMinor: FieldValue.increment(-amountMinor),
        totalDebitedMinor: FieldValue.increment(amountMinor),
        lastUpdated: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    tx.set(db.collection('transactions').doc(), {
      userId: uid,
      type: 'fx_debit',
      amountMinor,
      currencyCode: c,
      newBalanceMinor: next,
      ref,
      description: description ?? `FX debit ${c}`,
      status: 'completed',
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  const fresh = await getCurrencyBalance(uid, c);
  await mirrorBalance(uid, fresh);
  await mirrorTransaction({
    user_id: uid,
    amount: amountMinor,
    type: 'debit',
    description: description ?? `FX debit ${c}`,
    reference: ref,
    service: 'fx',
    currency_code: c,
  });
  return { currencyCode: c, newBalanceMinor: next, ref };
}

// ── Verified-quote conversion ────────────────────────────────────────────────

export interface FxConversionResult {
  from: string;
  to: string;
  debitedMinor: number;
  creditedMinor: number;
  newFromBalanceMinor: number;
  newToBalanceMinor: number;
  quoteId: string;
}

/**
 * Execute an X→Y conversion against a signed quote. The quote's signature and
 * expiry are verified, the quoteId is single-use, and debit+credit apply
 * atomically in one Firestore transaction.
 */
export async function convertWithQuote(uid: string, quote: SignedFxQuote): Promise<FxConversionResult> {
  const check = verifySignedQuote(quote);
  if (!check.valid) throw new Error(check.reason === 'EXPIRED' ? 'QUOTE_EXPIRED' : 'QUOTE_INVALID');
  const from = assertCode(quote.from);
  const to = assertCode(quote.to);
  assertPositiveInt(quote.amountMinor, 'quote.amountMinor');
  assertPositiveInt(quote.quotedMinor, 'quote.quotedMinor');

  // Replay guard — single use per quoteId.
  const seen = await safeGetJSON<{ uid: string }>(usedQuoteKey(quote.quoteId));
  if (seen) throw new Error('QUOTE_ALREADY_USED');

  const db = getAdminFirestore();
  if (!db) throw new Error('DB_OFFLINE');
  const fromRef = db.collection('wallets').doc(uid).collection('balances').doc(from);
  const toRef = db.collection('wallets').doc(uid).collection('balances').doc(to);

  let newFrom = 0;
  let newTo = 0;
  await db.runTransaction(async (tx) => {
    // Firestore idempotency guard (in addition to the Redis replay flag):
    // the claim is written atomically with the debit+credit.
    const claimKey = `fx_convert_${quote.quoteId}`;
    const priorClaim = await readIdempotencyClaim(tx, claimKey);
    if (priorClaim) throw new Error('QUOTE_ALREADY_USED');
    const [fromSnap, toSnap] = await Promise.all([tx.get(fromRef), tx.get(toRef)]);
    if (fromSnap.exists && fromSnap.data()?.isFrozen === true) throw new Error('BALANCE_FROZEN');
    if (toSnap.exists && toSnap.data()?.isFrozen === true) throw new Error('BALANCE_FROZEN');
    const fromBal = fromSnap.exists ? Number(fromSnap.data()?.balanceMinor ?? 0) : 0;
    if (fromBal < quote.amountMinor) throw new Error('INSUFFICIENT_FUNDS');
    newFrom = fromBal - quote.amountMinor;
    newTo = (toSnap.exists ? Number(toSnap.data()?.balanceMinor ?? 0) : 0) + quote.quotedMinor;

    tx.set(
      fromRef,
      {
        currencyCode: from,
        balanceMinor: FieldValue.increment(-quote.amountMinor),
        totalDebitedMinor: FieldValue.increment(quote.amountMinor),
        isFrozen: false,
        lastUpdated: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    tx.set(
      toRef,
      {
        currencyCode: to,
        balanceMinor: FieldValue.increment(quote.quotedMinor),
        totalCreditedMinor: FieldValue.increment(quote.quotedMinor),
        isFrozen: false,
        lastUpdated: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    const txRef = db.collection('transactions').doc();
    tx.set(txRef, {
      userId: uid,
      type: 'fx_convert',
      amountMinor: quote.amountMinor,
      currencyCode: from,
      quotedMinor: quote.quotedMinor,
      quoteCurrency: to,
      rateUsed: quote.rateUsed,
      quoteId: quote.quoteId,
      newFromBalanceMinor: newFrom,
      newToBalanceMinor: newTo,
      ref: `FXC-${quote.quoteId.slice(0, 8)}`,
      description: `FX convert ${from}→${to} @ ${quote.rateUsed}`,
      status: 'completed',
      createdAt: FieldValue.serverTimestamp(),
    });
    const claim: LedgerIdempotencyClaim = {
      idempotencyKey: claimKey,
      uid,
      type: 'fx_convert',
      txId: txRef.id,
      status: 'completed',
      amountMinor: quote.amountMinor,
      balanceAfterMinor: newTo,
      availableAfterMinor: newTo,
      reference: `FXC-${quote.quoteId.slice(0, 8)}`,
      createdAt: new Date().toISOString(),
      quoteId: quote.quoteId,
      from,
      to,
      quotedMinor: quote.quotedMinor,
    };
    writeIdempotencyClaim(tx, claim);
  });

  // Mark quote used (24h replay window — quotes themselves expire in ~60s).
  await safeSetJSON(usedQuoteKey(quote.quoteId), { uid }, 86_400);

  const [freshFrom, freshTo] = await Promise.all([getCurrencyBalance(uid, from), getCurrencyBalance(uid, to)]);
  await mirrorBalance(uid, freshFrom);
  await mirrorBalance(uid, freshTo);
  await mirrorTransaction({
    user_id: uid,
    amount: quote.amountMinor,
    type: 'debit',
    description: `FX convert ${from}→${to}`,
    reference: `FXC-${quote.quoteId.slice(0, 8)}`,
    service: 'fx',
    currency_code: from,
  });

  return {
    from,
    to,
    debitedMinor: quote.amountMinor,
    creditedMinor: quote.quotedMinor,
    newFromBalanceMinor: newFrom,
    newToBalanceMinor: newTo,
    quoteId: quote.quoteId,
  };
}
