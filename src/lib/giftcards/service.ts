/**
 * @fileOverview Gift-card redemption service (server-only).
 *
 * Boxo is the single outbound gift-card store. A customer submits
 * `brand + country + code`; the redemption id is
 * `sha256(brand|country|normalizedCode)` (raw codes are never stored; the
 * legacy `sha256(brand|code)` id is still checked so pre-migration cards
 * cannot be redeemed twice). Duplicate/used cards (`pending`, `approved`,
 * `already_used`, `invalid`) are rejected with `409 CARD_ALREADY_REDEEMED`.
 *
 * Quotes lock for a strict 20 seconds in the customer's selected payout
 * currency (XAF/USD/EUR). Partner cut + FX spread + volatility buffer +
 * EataLyft's 1–2% margin are deducted server-side; customers only ever see
 * the clean `netPayoutMinor` / `netPayoutFormatted`. Expired quotes refresh
 * at settlement time (`409 QUOTE_EXPIRED` + `newQuote`, margin preserved).
 *
 * Settlement is automated by the HMAC-verified Boxo webhook
 * (`POST /api/webhooks/giftcards`) with `POST /api/admin/giftcards/[id]/approve`
 * as the operator fallback: treasury balance is verified in
 * `platform_treasury/main`, the credit is claimed under `gc_payout_{id}`,
 * the user's wallet is credited (`wallets/{uid}` for XAF,
 * `wallets/{uid}/balances/{currency}` otherwise) and a notification is
 * written. `already_used`/`invalid` outcomes mark the record used, audit-log
 * the event and notify the user.
 *
 * Storage: Firestore `giftcard_redemptions/{id}` (client writes forbidden by
 * security rules; Admin SDK only).
 */
import { createHash } from 'node:crypto';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { decimalsFor, loadCurrentRates, loadFxCatalog, loadMargin } from '@/lib/fx/store';
import type { FxRatePoint } from '@/lib/fx/types';
import { loadServicePricingPolicy } from '@/lib/pricing/service-pricing-store';
import {
  applyWalletMutation,
  claimIdempotency,
  deterministicTxId,
  getIdempotencyClaim,
  type ApplyWalletMutationResult,
} from '@/lib/wallet/ledger';
import { creditCurrencyBalance } from '@/lib/fx/wallets';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

// ── Constants ──

/** Payout currencies customers may select for gift-card redemption. */
export const GIFT_CARD_PAYOUT_CURRENCIES = ['XAF', 'USD', 'EUR'] as const;
export type GiftCardPayoutCurrency = (typeof GIFT_CARD_PAYOUT_CURRENCIES)[number];

/** Strict 20s lock window for every payout quote. */
export const GIFT_CARD_QUOTE_TTL_MS = 20_000;

/** Statuses that permanently block re-redemption of the same code. */
const BLOCKING_STATUSES = new Set(['pending', 'approved', 'already_used', 'invalid']);

// ── Types ──

export type GiftcardRedemptionStatus = 'pending' | 'approved' | 'declined' | 'already_used' | 'invalid';

/** The only quote fields ever returned to customers. */
export interface PublicGiftcardQuote {
  id: string;
  brand: string;
  country: string;
  payoutCurrency: string;
  netPayoutMinor: number;
  netPayoutFormatted: string;
  status: GiftcardRedemptionStatus;
  expiresAt: string;
}

export interface GiftcardRedemption {
  id: string;
  uid: string;
  brand: string;
  country: string;
  codeHash: string;
  currency: string;
  faceValueMinor: number;
  payoutCurrency: string;
  netPayoutMinor: number;
  /** Legacy XAF quote mirror (equals netPayoutMinor when payout is XAF). */
  quotedXafMinor: number;
  rateUsed: number;
  marketRate: number;
  spreadPercent: number;
  volatilityBufferPercent: number;
  partnerCutPercent: number;
  platformMarginPercent: number;
  status: GiftcardRedemptionStatus;
  idempotencyKey: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  txId: string | null;
  expiresAt: string;
  createdAt: string;
}

export class GiftcardError extends Error {
  public newQuote: PublicGiftcardQuote | null = null;
  constructor(
    public readonly code:
      | 'REDEMPTION_EXISTS'
      | 'CARD_ALREADY_REDEEMED'
      | 'NOT_FOUND'
      | 'ALREADY_DECLINED'
      | 'ALREADY_APPROVED'
      | 'ALREADY_USED'
      | 'RATE_UNAVAILABLE'
      | 'BELOW_MINIMUM'
      | 'UNKNOWN_CURRENCY'
      | 'UNSUPPORTED_PAYOUT_CURRENCY'
      | 'QUOTE_EXPIRED'
      | 'INSUFFICIENT_TREASURY'
      | 'DB_OFFLINE',
    message: string,
  ) {
    super(message);
    this.name = 'GiftcardError';
  }
}

const CODE_RE = /^[A-Z]{3}$/;
const COUNTRY_RE = /^[A-Z]{2}$/;

// ── Helpers ──

type Db = ReturnType<typeof getAdminFirestore>;

function getDb(): NonNullable<Db> {
  const db = getAdminFirestore();
  if (!db) throw new GiftcardError('DB_OFFLINE', 'Firestore is not configured on this server.');
  return db;
}

export function normalizeGiftCardCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]/g, '');
}

function normalizeBrand(brand: string): string {
  return brand.trim().toLowerCase();
}

export function normalizeGiftCardCountry(country: string | undefined | null): string {
  const c = (country ?? '').trim().toUpperCase();
  return COUNTRY_RE.test(c) ? c : 'CM';
}

/** Canonical redemption id: sha256(brand|country|normalizedCode). */
export function hashGiftCardCode(brand: string, country: string, code: string): string {
  return createHash('sha256')
    .update(`${normalizeBrand(brand)}|${normalizeGiftCardCountry(country)}|${normalizeGiftCardCode(code)}`)
    .digest('hex');
}

/** Pre-migration redemption id: sha256(brand|normalizedCode). Guard-checked only. */
export function legacyHashGiftCardCode(brand: string, code: string): string {
  return createHash('sha256')
    .update(`${normalizeBrand(brand)}|${normalizeGiftCardCode(code)}`)
    .digest('hex');
}

export function defaultCountryForPayout(payoutCurrency: string): string {
  switch (payoutCurrency.trim().toUpperCase()) {
    case 'USD':
      return 'US';
    case 'EUR':
      return 'DE';
    default:
      return 'CM';
  }
}

export function volatilityBufferPercent(): number {
  const raw = Number(process.env.FX_VOLATILITY_BUFFER_PERCENT ?? 1);
  return Number.isFinite(raw) && raw >= 0 && raw < 100 ? raw : 1;
}

/** EataLyft gift-card margin, clamped to the required 1–2% band. */
export function platformMarginPercent(): number {
  const raw = Number(process.env.GIFTCARD_PLATFORM_MARGIN_PERCENT ?? 1.5);
  if (!Number.isFinite(raw)) return 1.5;
  return Math.min(2, Math.max(1, raw));
}

export function formatPayoutMinor(minor: number, currency: string, decimals: number): string {
  const major = minor / 10 ** decimals;
  return `${major.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${currency}`;
}

export function toPublicQuote(r: GiftcardRedemption, decimals: number): PublicGiftcardQuote {
  return {
    id: r.id,
    brand: r.brand,
    country: r.country,
    payoutCurrency: r.payoutCurrency,
    netPayoutMinor: r.netPayoutMinor,
    netPayoutFormatted: formatPayoutMinor(r.netPayoutMinor, r.payoutCurrency, decimals),
    status: r.status,
    expiresAt: r.expiresAt,
  };
}

function findRate(points: FxRatePoint[], base: string, quote: string): number | null {
  if (base === quote) return 1;
  const direct = points.find((p) => p.base === base && p.quote === quote);
  if (direct && direct.rate > 0) return direct.rate;
  // Triangulate through USD: base→USD × USD→quote.
  if (base !== 'USD' && quote !== 'USD') {
    const toUsd = points.find((p) => p.base === base && p.quote === 'USD');
    const fromUsd = points.find((p) => p.base === 'USD' && p.quote === quote);
    if (toUsd && fromUsd && toUsd.rate > 0 && fromUsd.rate > 0) return toUsd.rate * fromUsd.rate;
  }
  return null;
}

interface ComputedQuote {
  payoutCurrency: string;
  netPayoutMinor: number;
  quotedXafMinor: number;
  rateUsed: number;
  marketRate: number;
  spreadPercent: number;
  volatilityBufferPercent: number;
  partnerCutPercent: number;
  platformMarginPercent: number;
  payoutDecimals: number;
}

async function computePayoutQuote(input: {
  fromCurrency: string;
  payoutCurrency: string;
  faceValueMinor: number;
}): Promise<ComputedQuote> {
  const from = input.fromCurrency.toUpperCase();
  const payout = input.payoutCurrency.toUpperCase();

  const bufferPercent = volatilityBufferPercent();
  const marginPercent = platformMarginPercent();
  let partnerCutPercent = 0;
  try {
    partnerCutPercent = (await loadServicePricingPolicy()).partnerCommissionPercent ?? 0;
  } catch {
    partnerCutPercent = 0;
  }

  const rates = await loadCurrentRates();
  const marketRate = findRate(rates, from, payout);
  if (!marketRate || !(marketRate > 0)) {
    throw new GiftcardError('RATE_UNAVAILABLE', `No current ${from}→${payout} rate for this gift card.`);
  }

  const margin = await loadMargin(from, payout);
  const deductionPercent = margin.spreadPercent + bufferPercent + partnerCutPercent + marginPercent;
  const rateUsed = marketRate * (1 - deductionPercent / 100);
  if (!(rateUsed > 0)) {
    throw new GiftcardError('RATE_UNAVAILABLE', 'Spread + buffer + fees zero the rate.');
  }

  const catalog = await loadFxCatalog();
  const decFrom = decimalsFor(catalog, from);
  const payoutDecimals = decimalsFor(catalog, payout);
  const grossMinor = Math.round((input.faceValueMinor / 10 ** decFrom) * rateUsed * 10 ** payoutDecimals);
  const netPayoutMinor = grossMinor - margin.fixedFeeMinor;
  if (netPayoutMinor <= 0) {
    throw new GiftcardError('BELOW_MINIMUM', 'Face value is below the convertible minimum after fees.');
  }

  let quotedXafMinor = netPayoutMinor;
  if (payout !== 'XAF') {
    const xafRate = findRate(rates, from, 'XAF');
    if (xafRate) {
      const decXaf = decimalsFor(catalog, 'XAF');
      const xafRateUsed = xafRate * (1 - deductionPercent / 100);
      quotedXafMinor = Math.max(
        0,
        Math.round((input.faceValueMinor / 10 ** decFrom) * xafRateUsed * 10 ** decXaf) - margin.fixedFeeMinor,
      );
    }
  }

  return {
    payoutCurrency: payout,
    netPayoutMinor,
    quotedXafMinor,
    rateUsed,
    marketRate,
    spreadPercent: margin.spreadPercent,
    volatilityBufferPercent: bufferPercent,
    partnerCutPercent,
    platformMarginPercent: marginPercent,
    payoutDecimals,
  };
}

async function decimalsForPayout(payoutCurrency: string): Promise<number> {
  const catalog = await loadFxCatalog();
  return decimalsFor(catalog, payoutCurrency);
}

async function notifyGiftCardUser(
  db: NonNullable<Db>,
  input: { uid: string; title: string; body: string; redemptionId: string; kind: 'credited' | 'already_used' | 'treasury' },
): Promise<void> {
  try {
    const ref = db.collection('notifications').doc();
    const data = {
      uid: input.uid,
      userId: input.uid,
      type: `giftcard_${input.kind}`,
      title: input.title,
      body: input.body,
      redemptionId: input.redemptionId,
      read: false,
      createdAt: new Date().toISOString(),
    };
    await ref.set(data);
    await db.collection('users').doc(input.uid).collection('notifications').doc(ref.id).set(data, { merge: true });
  } catch {
    // Notification is best-effort; settlement already committed.
  }
}

/**
 * Verifies (and deducts) the payout from `platform_treasury/main`.
 * Returns false only when a numeric treasury balance exists and is below the
 * payout; a missing/unseeded treasury doc does not block settlement.
 */
async function verifyAndDeductTreasury(
  db: NonNullable<Db>,
  payoutCurrency: string,
  amountMinor: number,
): Promise<boolean> {
  const ref = db.collection('platform_treasury').doc('main');
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return true;
    const data = (snap.data() ?? {}) as Record<string, unknown>;
    const balances = (data.balances ?? {}) as Record<string, unknown>;
    const balanceCandidates: Array<{ apply: (next: number) => void; value: number }> = [];

    const nested = balances[payoutCurrency];
    if (typeof nested === 'number') {
      balanceCandidates.push({
        value: nested,
        apply: (next) => tx.update(ref, { [`balances.${payoutCurrency}`]: next }),
      });
    }
    const flatKey = `${payoutCurrency.toLowerCase()}BalanceMinor`;
    if (typeof data[flatKey] === 'number') {
      balanceCandidates.push({
        value: data[flatKey] as number,
        apply: (next) => tx.update(ref, { [flatKey]: next }),
      });
    }
    if (payoutCurrency === 'XAF' && typeof data.balanceMinor === 'number') {
      balanceCandidates.push({
        value: data.balanceMinor as number,
        apply: (next) => tx.update(ref, { balanceMinor: next }),
      });
    }
    if (balanceCandidates.length === 0) return true;
    const primary = balanceCandidates[0];
    if (primary.value < amountMinor) return false;
    primary.apply(primary.value - amountMinor);
    tx.update(ref, { updatedAt: new Date().toISOString() });
    return true;
  });
}

// ── Create (quote + claim) ──

export interface CreateRedemptionInput {
  uid: string;
  brand: string;
  code: string;
  country?: string;
  currency: string;
  faceValueMinor: number;
  payoutCurrency?: string;
}

export async function createGiftCardRedemption(
  input: CreateRedemptionInput,
): Promise<{ redemption: GiftcardRedemption; quote: PublicGiftcardQuote }> {
  const from = input.currency?.toUpperCase().trim();
  if (!from || !CODE_RE.test(from)) {
    throw new GiftcardError('UNKNOWN_CURRENCY', 'currency must be an ISO 4217 code (3 letters).');
  }
  const payout = (input.payoutCurrency ?? 'XAF').toUpperCase().trim();
  if (!(GIFT_CARD_PAYOUT_CURRENCIES as readonly string[]).includes(payout)) {
    throw new GiftcardError('UNSUPPORTED_PAYOUT_CURRENCY', 'payoutCurrency must be one of XAF, USD, EUR.');
  }
  if (!Number.isInteger(input.faceValueMinor) || input.faceValueMinor <= 0) {
    throw new GiftcardError('BELOW_MINIMUM', 'faceValueMinor must be a positive integer (minor units).');
  }

  const country = input.country ? normalizeGiftCardCountry(input.country) : defaultCountryForPayout(payout);
  const codeHash = hashGiftCardCode(input.brand, country, input.code);
  const legacyHash = legacyHashGiftCardCode(input.brand, input.code);

  const db = getDb();
  const ref = db.collection('giftcard_redemptions').doc(codeHash);

  // Duplicate / used-card guard (canonical id + legacy id).
  const assertNotBlocked = (data: Record<string, unknown> | undefined) => {
    const status = typeof data?.status === 'string' ? data.status : '';
    if (BLOCKING_STATUSES.has(status)) {
      throw new GiftcardError(
        'CARD_ALREADY_REDEEMED',
        'This gift card has already been used and cannot be redeemed again',
      );
    }
  };
  const existing = await ref.get();
  if (existing.exists) assertNotBlocked(existing.data());
  if (legacyHash !== codeHash) {
    const legacySnap = await db.collection('giftcard_redemptions').doc(legacyHash).get();
    if (legacySnap.exists) assertNotBlocked(legacySnap.data());
  }

  const computed = await computePayoutQuote({
    fromCurrency: from,
    payoutCurrency: payout,
    faceValueMinor: input.faceValueMinor,
  });

  const now = Date.now();
  const redemption: GiftcardRedemption = {
    id: codeHash,
    uid: input.uid,
    brand: input.brand.trim(),
    country,
    codeHash,
    currency: from,
    faceValueMinor: input.faceValueMinor,
    payoutCurrency: payout,
    netPayoutMinor: computed.netPayoutMinor,
    quotedXafMinor: computed.quotedXafMinor,
    rateUsed: computed.rateUsed,
    marketRate: computed.marketRate,
    spreadPercent: computed.spreadPercent,
    volatilityBufferPercent: computed.volatilityBufferPercent,
    partnerCutPercent: computed.partnerCutPercent,
    platformMarginPercent: computed.platformMarginPercent,
    status: 'pending',
    idempotencyKey: null,
    reviewedBy: null,
    reviewedAt: null,
    txId: null,
    expiresAt: new Date(now + GIFT_CARD_QUOTE_TTL_MS).toISOString(),
    createdAt: new Date(now).toISOString(),
  };

  // Claim atomically; a declined record may be resubmitted (fields reset).
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) assertNotBlocked(snap.data());
    tx.set(ref, redemption);
  });

  return { redemption, quote: toPublicQuote(redemption, computed.payoutDecimals) };
}

// ── Settlement (automated webhook + admin fallback share this path) ──

export interface SettleGiftCardResult {
  redemption: GiftcardRedemption;
  credit: ApplyWalletMutationResult;
}

async function refreshExpiredQuote(
  db: NonNullable<Db>,
  redemptionId: string,
  current: GiftcardRedemption,
): Promise<GiftcardRedemption> {
  const computed = await computePayoutQuote({
    fromCurrency: current.currency,
    payoutCurrency: current.payoutCurrency,
    faceValueMinor: current.faceValueMinor,
  });
  const refreshed: GiftcardRedemption = {
    ...current,
    netPayoutMinor: computed.netPayoutMinor,
    quotedXafMinor: computed.quotedXafMinor,
    rateUsed: computed.rateUsed,
    marketRate: computed.marketRate,
    spreadPercent: computed.spreadPercent,
    volatilityBufferPercent: computed.volatilityBufferPercent,
    partnerCutPercent: computed.partnerCutPercent,
    platformMarginPercent: computed.platformMarginPercent,
    status: 'pending',
    expiresAt: new Date(Date.now() + GIFT_CARD_QUOTE_TTL_MS).toISOString(),
  };
  const ref = db.collection('giftcard_redemptions').doc(redemptionId);
  await ref.set(refreshed, { merge: true });
  return refreshed;
}

export async function settleGiftCardRedemption(
  id: string,
  reviewedBy: string,
  source: 'webhook' | 'admin_approve' = 'admin_approve',
): Promise<SettleGiftCardResult> {
  const db = getDb();
  const ref = db.collection('giftcard_redemptions').doc(id);
  const idempotencyKey = `gc_payout_${id}`;

  const snap = await ref.get();
  if (!snap.exists) throw new GiftcardError('NOT_FOUND', 'Gift card redemption not found.');
  const current = snap.data() as GiftcardRedemption;

  if (current.status === 'declined') {
    throw new GiftcardError('ALREADY_DECLINED', 'This redemption was already declined.');
  }
  if (current.status === 'already_used' || current.status === 'invalid') {
    throw new GiftcardError(
      'CARD_ALREADY_REDEEMED',
      'This gift card has already been used and cannot be redeemed again',
    );
  }

  // Strict 20s lock: refresh the quote (margin preserved) and reject.
  if (current.status === 'pending' && Date.now() > Date.parse(current.expiresAt)) {
    const refreshed = await refreshExpiredQuote(db, id, current);
    const err = new GiftcardError('QUOTE_EXPIRED', 'The rate lock expired. A refreshed quote has been issued.');
    err.newQuote = toPublicQuote(refreshed, await decimalsForPayout(refreshed.payoutCurrency));
    throw err;
  }

  // Treasury must cover the payout before any credit lands.
  const payoutCurrency = (current.payoutCurrency || 'XAF').toUpperCase();
  const netPayoutMinor = current.netPayoutMinor;
  const treasuryOk = await verifyAndDeductTreasury(db, payoutCurrency, netPayoutMinor);
  if (!treasuryOk) {
    await writeAdminAuditLog({
      actorUid: reviewedBy,
      actorRole: source === 'webhook' ? 'boxo_webhook' : 'wallet_operator',
      action: 'giftcard_treasury_insufficient',
      targetType: 'giftcard_redemption',
      targetId: id,
      details: { payoutCurrency, netPayoutMinor, source },
    });
    throw new GiftcardError('INSUFFICIENT_TREASURY', 'Platform treasury balance is insufficient for this payout.');
  }

  // Atomically claim the settlement (pending → approved).
  const redemption = await db.runTransaction(async (tx) => {
    const txSnap = await tx.get(ref);
    if (!txSnap.exists) throw new GiftcardError('NOT_FOUND', 'Gift card redemption not found.');
    const txCurrent = txSnap.data() as GiftcardRedemption;
    if (txCurrent.status === 'declined') {
      throw new GiftcardError('ALREADY_DECLINED', 'This redemption was already declined.');
    }
    if (txCurrent.status === 'already_used' || txCurrent.status === 'invalid') {
      throw new GiftcardError(
        'CARD_ALREADY_REDEEMED',
        'This gift card has already been used and cannot be redeemed again',
      );
    }
    if (txCurrent.status === 'approved') return txCurrent;
    const updated: GiftcardRedemption = {
      ...txCurrent,
      status: 'approved',
      reviewedBy,
      reviewedAt: new Date().toISOString(),
      idempotencyKey,
    };
    tx.set(ref, updated);
    return updated;
  });

  // Idempotent credit — safe to retry settle after a partial failure.
  let credit: ApplyWalletMutationResult;
  if (payoutCurrency === 'XAF') {
    credit = await applyWalletMutation({
      idempotencyKey,
      uid: redemption.uid,
      type: 'gift_card_redemption',
      direction: 'credit',
      amountMinor: netPayoutMinor,
      currency: 'XAF',
      reference: `gc_${id.slice(0, 16)}`,
      description: `Gift card redemption (${redemption.brand})`,
      metadata: { brand: redemption.brand, country: redemption.country, redemptionId: id, reviewedBy, source },
    });
  } else {
    const txId = deterministicTxId(idempotencyKey, redemption.uid);
    const prior = await getIdempotencyClaim(idempotencyKey);
    if (prior) {
      credit = {
        applied: false,
        replayed: true,
        txId: prior.txId,
        balanceAfterMinor: prior.balanceAfterMinor,
        availableAfterMinor: prior.availableAfterMinor,
        idempotencyKey,
      };
    } else {
      // Claim first so a retry can never double-credit the FX sub-wallet.
      await claimIdempotency({
        idempotencyKey,
        uid: redemption.uid,
        type: 'gift_card_redemption',
        txId,
        status: 'processing',
        amountMinor: netPayoutMinor,
        balanceAfterMinor: 0,
        availableAfterMinor: 0,
        reference: `gc_${id.slice(0, 16)}`,
        currency: payoutCurrency,
        metadata: { brand: redemption.brand, country: redemption.country, redemptionId: id, source },
      });
      const fxCredit = await creditCurrencyBalance(
        redemption.uid,
        payoutCurrency,
        netPayoutMinor,
        `gc_${id.slice(0, 16)}`,
        `Gift card redemption (${redemption.brand})`,
      );
      credit = {
        applied: true,
        replayed: false,
        txId,
        balanceAfterMinor: fxCredit.newBalanceMinor,
        availableAfterMinor: fxCredit.newBalanceMinor,
        idempotencyKey,
      };
      await db.collection('ledger_idempotency').doc(idempotencyKey.replace(/\//g, '_').slice(0, 512)).set(
        { status: 'completed', balanceAfterMinor: fxCredit.newBalanceMinor, availableAfterMinor: fxCredit.newBalanceMinor },
        { merge: true },
      );
    }
  }

  if (redemption.txId !== credit.txId) {
    await ref.update({ txId: credit.txId });
  }

  const payoutDecimals = await decimalsForPayout(payoutCurrency);
  await writeAdminAuditLog({
    actorUid: reviewedBy,
    actorRole: source === 'webhook' ? 'boxo_webhook' : 'wallet_operator',
    action: 'giftcard_approved',
    targetType: 'giftcard_redemption',
    targetId: id,
    details: {
      customerUid: redemption.uid,
      brand: redemption.brand,
      payoutCurrency,
      netPayoutMinor,
      txId: credit.txId,
      idempotencyKey,
      source,
    },
  });
  await notifyGiftCardUser(db, {
    uid: redemption.uid,
    title: 'Gift card credited',
    body: `Your ${redemption.brand} gift card was redeemed — ${formatPayoutMinor(netPayoutMinor, payoutCurrency, payoutDecimals)} added to your ${payoutCurrency} wallet.`,
    redemptionId: id,
    kind: 'credited',
  });

  return { redemption: { ...redemption, txId: credit.txId }, credit };
}

export async function approveGiftCardRedemption(
  id: string,
  reviewedBy: string,
): Promise<SettleGiftCardResult> {
  return settleGiftCardRedemption(id, reviewedBy, 'admin_approve');
}

// ── Already-used / invalid handling (webhook) ──

export async function markGiftCardAlreadyUsed(
  id: string,
  actorUid: string,
  actorRole: string,
  reportedStatus: string,
): Promise<GiftcardRedemption | null> {
  const db = getDb();
  const ref = db.collection('giftcard_redemptions').doc(id);
  const updated = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const current = snap.data() as GiftcardRedemption;
    if (current.status === 'approved') return current;
    if (current.status === 'already_used') return current;
    const next: GiftcardRedemption = {
      ...current,
      status: 'already_used',
      reviewedBy: actorUid,
      reviewedAt: new Date().toISOString(),
    };
    tx.set(ref, next);
    return next;
  });
  if (!updated) return null;

  await writeAdminAuditLog({
    actorUid,
    actorRole,
    action: 'giftcard_already_used',
    targetType: 'giftcard_redemption',
    targetId: id,
    details: { customerUid: updated.uid, brand: updated.brand, reportedStatus },
  });
  await notifyGiftCardUser(db, {
    uid: updated.uid,
    title: 'Gift card already used',
    body: `This ${updated.brand} gift card has already been used and cannot be credited again. No payout was made.`,
    redemptionId: id,
    kind: 'already_used',
  });
  return updated;
}

// ── Webhook event dispatch (Boxo) ──

export type GiftCardWebhookOutcome =
  | { kind: 'settled'; redemptionId: string; txId: string; netPayoutMinor: number; payoutCurrency: string }
  | { kind: 'already_used'; redemptionId: string }
  | { kind: 'ignored'; reason: string };

function pickString(payload: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const v = payload[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

export async function handleGiftCardWebhookEvent(payload: Record<string, unknown>): Promise<GiftCardWebhookOutcome> {
  const redemptionId =
    pickString(payload, ['redemptionId', 'redemption_id', 'codeHash', 'code_hash', 'id']) ??
    pickString(payload, ['transactionId', 'transaction_id', 'orderId', 'order_id']);
  const rawStatus = (pickString(payload, ['status', 'state', 'event']) ?? '').toLowerCase();

  if (!redemptionId) return { kind: 'ignored', reason: 'missing redemption id' };

  if (['valid', 'approved', 'success', 'succeeded', 'completed', 'settled'].includes(rawStatus)) {
    const { redemption, credit } = await settleGiftCardRedemption(redemptionId, 'boxo-webhook', 'webhook');
    return {
      kind: 'settled',
      redemptionId,
      txId: credit.txId,
      netPayoutMinor: redemption.netPayoutMinor,
      payoutCurrency: redemption.payoutCurrency,
    };
  }

  if (['already_used', 'already used', 'used', 'redeemed', 'invalid', 'failed', 'errored', 'rejected'].includes(rawStatus)) {
    const marked = await markGiftCardAlreadyUsed(redemptionId, 'boxo-webhook', 'boxo_webhook', rawStatus);
    if (!marked) return { kind: 'ignored', reason: 'redemption not found' };
    return { kind: 'already_used', redemptionId };
  }

  return { kind: 'ignored', reason: `unhandled status: ${rawStatus || '(empty)'}` };
}

// ── Decline ──

export async function declineGiftCardRedemption(
  id: string,
  reviewedBy: string,
): Promise<GiftcardRedemption> {
  const db = getDb();
  const ref = db.collection('giftcard_redemptions').doc(id);
  const updated = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new GiftcardError('NOT_FOUND', 'Gift card redemption not found.');
    const current = snap.data() as GiftcardRedemption;
    if (current.status === 'approved') {
      throw new GiftcardError('ALREADY_APPROVED', 'This redemption was already approved and paid out.');
    }
    if (current.status === 'already_used') {
      throw new GiftcardError(
        'CARD_ALREADY_REDEEMED',
        'This gift card has already been used and cannot be redeemed again',
      );
    }
    if (current.status === 'declined') return current;
    const next: GiftcardRedemption = {
      ...current,
      status: 'declined',
      reviewedBy,
      reviewedAt: new Date().toISOString(),
    };
    tx.set(ref, next);
    return next;
  });

  if (updated.status === 'declined' && updated.reviewedBy === reviewedBy) {
    await writeAdminAuditLog({
      actorUid: reviewedBy,
      actorRole: 'wallet_operator',
      action: 'giftcard_declined',
      targetType: 'giftcard_redemption',
      targetId: id,
      details: { customerUid: updated.uid, brand: updated.brand },
    });
  }

  return updated;
}
