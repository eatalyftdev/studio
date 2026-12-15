/**
 * @fileOverview Gift-card redemption service (server-only).
 *
 * Flow: a customer submits `brand + code`; the redemption id is
 * `sha256(brand|normalizedCode)` (raw codes are never stored). A strict-20s
 * FX buy quote locks the XAF credit at market rate minus the pair spread
 * minus an additional volatility buffer. A `wallet_operator`/`admin` then
 * approves (atomic credit via the idempotent wallet ledger, key
 * `gc_payout_{id}`) or declines — both auditable with `reviewedBy`.
 *
 * Storage: Firestore `giftcard_redemptions/{id}` (client writes forbidden by
 * security rules; Admin SDK only).
 */
import { createHash } from 'node:crypto';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { decimalsFor, loadCurrentRates, loadFxCatalog, loadMargin } from '@/lib/fx/store';
import { applyWalletMutation, type ApplyWalletMutationResult } from '@/lib/wallet/ledger';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export type GiftcardRedemptionStatus = 'pending' | 'approved' | 'declined';

export interface GiftcardRedemption {
  id: string;
  uid: string;
  brand: string;
  codeHash: string;
  currency: string;
  faceValueMinor: number;
  quotedXafMinor: number;
  rateUsed: number;
  marketRate: number;
  spreadPercent: number;
  volatilityBufferPercent: number;
  status: GiftcardRedemptionStatus;
  idempotencyKey: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  txId: string | null;
  expiresAt: string;
  createdAt: string;
}

export class GiftcardError extends Error {
  constructor(
    public readonly code: 'REDEMPTION_EXISTS' | 'NOT_FOUND' | 'ALREADY_DECLINED' | 'ALREADY_APPROVED' | 'RATE_UNAVAILABLE' | 'BELOW_MINIMUM' | 'UNKNOWN_CURRENCY' | 'DB_OFFLINE',
    message: string,
  ) {
    super(message);
    this.name = 'GiftcardError';
  }
}

const CODE_RE = /^[A-Z]{3}$/;

/** Strict 20s lock window for the FX buy quote on every redemption. */
export const GIFT_CARD_QUOTE_TTL_MS = 20_000;

function getDb() {
  const db = getAdminFirestore();
  if (!db) throw new GiftcardError('DB_OFFLINE', 'Firestore is not configured on this server.');
  return db;
}

export function normalizeGiftCardCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]/g, '');
}

export function hashGiftCardCode(brand: string, code: string): string {
  return createHash('sha256')
    .update(`${brand.trim().toLowerCase()}|${normalizeGiftCardCode(code)}`)
    .digest('hex');
}

export function volatilityBufferPercent(): number {
  const raw = Number(process.env.FX_VOLATILITY_BUFFER_PERCENT ?? 1);
  return Number.isFinite(raw) && raw >= 0 && raw < 100 ? raw : 1;
}

export interface CreateRedemptionInput {
  uid: string;
  brand: string;
  code: string;
  currency: string;
  faceValueMinor: number;
}

export async function createGiftCardRedemption(input: CreateRedemptionInput): Promise<GiftcardRedemption> {
  const from = input.currency?.toUpperCase().trim();
  if (!from || !CODE_RE.test(from)) {
    throw new GiftcardError('UNKNOWN_CURRENCY', 'currency must be an ISO 4217 code (3 letters).');
  }
  if (!Number.isInteger(input.faceValueMinor) || input.faceValueMinor <= 0) {
    throw new GiftcardError('BELOW_MINIMUM', 'faceValueMinor must be a positive integer (minor units).');
  }

  const db = getDb();
  const codeHash = hashGiftCardCode(input.brand, input.code);
  const ref = db.collection('giftcard_redemptions').doc(codeHash);
  const existing = await ref.get();
  if (existing.exists) {
    throw new GiftcardError('REDEMPTION_EXISTS', 'This gift card code has already been submitted.');
  }

  const bufferPercent = volatilityBufferPercent();
  const rates = await loadCurrentRates();
  const point = rates.find((p) => p.base === from && p.quote === 'XAF');
  if (!point || !(point.rate > 0)) {
    throw new GiftcardError('RATE_UNAVAILABLE', `No current ${from}→XAF rate for this gift card.`);
  }
  const margin = await loadMargin(from, 'XAF');
  const deductionPercent = margin.spreadPercent + bufferPercent;
  const rateUsed = point.rate * (1 - deductionPercent / 100);
  if (!(rateUsed > 0)) {
    throw new GiftcardError('RATE_UNAVAILABLE', 'Spread + volatility buffer zeroes the rate.');
  }

  const catalog = await loadFxCatalog();
  const decFrom = decimalsFor(catalog, from);
  const decTo = decimalsFor(catalog, 'XAF');
  const grossMinor = Math.round((input.faceValueMinor / 10 ** decFrom) * rateUsed * 10 ** decTo);
  const quotedXafMinor = grossMinor - margin.fixedFeeMinor;
  if (quotedXafMinor <= 0) {
    throw new GiftcardError('BELOW_MINIMUM', 'Face value is below the convertible minimum after fees.');
  }

  const now = Date.now();
  const redemption: GiftcardRedemption = {
    id: codeHash,
    uid: input.uid,
    brand: input.brand.trim(),
    codeHash,
    currency: from,
    faceValueMinor: input.faceValueMinor,
    quotedXafMinor,
    rateUsed,
    marketRate: point.rate,
    spreadPercent: margin.spreadPercent,
    volatilityBufferPercent: bufferPercent,
    status: 'pending',
    idempotencyKey: null,
    reviewedBy: null,
    reviewedAt: null,
    txId: null,
    expiresAt: new Date(now + GIFT_CARD_QUOTE_TTL_MS).toISOString(),
    createdAt: new Date(now).toISOString(),
  };

  // Claim the code atomically so concurrent submissions cannot double-queue.
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      throw new GiftcardError('REDEMPTION_EXISTS', 'This gift card code has already been submitted.');
    }
    tx.set(ref, redemption);
  });

  return redemption;
}

export async function approveGiftCardRedemption(
  id: string,
  reviewedBy: string,
): Promise<{ redemption: GiftcardRedemption; credit: ApplyWalletMutationResult }> {
  const db = getDb();
  const ref = db.collection('giftcard_redemptions').doc(id);

  const redemption = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new GiftcardError('NOT_FOUND', 'Gift card redemption not found.');
    const current = snap.data() as GiftcardRedemption;
    if (current.status === 'declined') {
      throw new GiftcardError('ALREADY_DECLINED', 'This redemption was already declined.');
    }
    if (current.status === 'approved') return current;
    const updated: GiftcardRedemption = {
      ...current,
      status: 'approved',
      reviewedBy,
      reviewedAt: new Date().toISOString(),
      idempotencyKey: `gc_payout_${id}`,
    };
    tx.set(ref, updated);
    return updated;
  });

  // Idempotent credit — safe to retry approve after a partial failure.
  const credit = await applyWalletMutation({
    idempotencyKey: `gc_payout_${id}`,
    uid: redemption.uid,
    type: 'gift_card_redemption',
    direction: 'credit',
    amountMinor: redemption.quotedXafMinor,
    currency: 'XAF',
    reference: `gc_${id.slice(0, 16)}`,
    description: `Gift card redemption (${redemption.brand})`,
    metadata: { brand: redemption.brand, redemptionId: id, reviewedBy },
  });

  if (redemption.txId !== credit.txId) {
    await ref.update({ txId: credit.txId });
  }

  await writeAdminAuditLog({
    actorUid: reviewedBy,
    actorRole: 'wallet_operator',
    action: 'giftcard_approved',
    targetType: 'giftcard_redemption',
    targetId: id,
    details: {
      customerUid: redemption.uid,
      brand: redemption.brand,
      creditedXafMinor: redemption.quotedXafMinor,
      txId: credit.txId,
      idempotencyKey: redemption.idempotencyKey,
    },
  });

  return { redemption: { ...redemption, txId: credit.txId }, credit };
}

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
    if (current.status === 'declined') return current;
    const updated: GiftcardRedemption = {
      ...current,
      status: 'declined',
      reviewedBy,
      reviewedAt: new Date().toISOString(),
    };
    tx.set(ref, updated);
    return updated;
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
