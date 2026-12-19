/**
 * EataLyft KYC — Tier + limits gate (Phase 3, server-only).
 *
 * ONE central check used by every money-movement endpoint:
 *   await requireKycTier({ uid, service, amountMinor, currency, direction })
 * UI hiding is convenience only — the API rejects with typed errors:
 *   KYC_TIER_REQUIRED (403 + requiredTier), KYC_LIMIT_SINGLE/DAILY/MONTHLY (422).
 *
 * Per-service minimum tiers default below; admins override via the
 * `kyc_service_min_tier` app_settings JSON. Limits come from
 * `kyc_tier_limits` (service exact row wins, `*` row fills gaps).
 * Spend sums read Firestore `transactions` (bounded scan, debit-side types).
 */
import { NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { ensureProfile } from './service';

export type KycGateService =
  | 'wallet' | 'transfer' | 'convert' | 'topup' | 'payout'
  | 'cards' | 'giftcards' | 'esim' | 'tickets' | 'hotels';

const DEFAULT_MIN_TIER: Record<KycGateService, number> = {
  wallet: 0,
  transfer: 1,
  convert: 1,     // XAF→foreign (international) is raised to 2 at the call site
  topup: 0,
  payout: 1,
  cards: 1,
  giftcards: 0,
  esim: 0,
  tickets: 0,
  hotels: 0,
};

export class KycGateError extends Error {
  code: 'KYC_TIER_REQUIRED' | 'KYC_LIMIT_SINGLE' | 'KYC_LIMIT_DAILY' | 'KYC_LIMIT_MONTHLY' | 'KYC_UNAVAILABLE';
  status: number;
  requiredTier?: number;
  currentTier?: number;
  constructor(code: KycGateError['code'], message: string, status: number, requiredTier?: number, currentTier?: number) {
    super(message);
    this.name = 'KycGateError';
    this.code = code;
    this.status = status;
    this.requiredTier = requiredTier;
    this.currentTier = currentTier;
  }
}

export function gateResponse(err: KycGateError): NextResponse {
  return NextResponse.json(
    {
      error: err.code,
      message: err.message,
      ...(err.requiredTier !== undefined ? { requiredTier: err.requiredTier, currentTier: err.currentTier } : {}),
    },
    { status: err.status },
  );
}

interface ResolvedLimits {
  dailyMax: number | null;
  monthlyMax: number | null;
  singleMax: number | null;
}

const limitsCache = new Map<string, { limits: ResolvedLimits; expires: number }>();

async function serviceMinTiers(): Promise<Record<string, number>> {
  try {
    const db = getAdminFirestore();
    if (db) {
      const doc = await db.collection('system').doc('app_settings').get();
      if (doc.exists) {
        const d = doc.data() as Record<string, unknown>;
        const v = d['kyc_service_min_tier'];
        if (v && typeof v === 'object') return v as Record<string, number>;
      }
    }
  } catch {
    // defaults
  }
  return {};
}

export async function minTierFor(service: KycGateService): Promise<number> {
  const overrides = await serviceMinTiers();
  const v = overrides[service];
  return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 2 ? (v as number) : DEFAULT_MIN_TIER[service];
}

export async function limitsFor(tier: number, currency: string, service: KycGateService): Promise<ResolvedLimits> {
  const key = `${tier}:${currency}:${service}`;
  const hit = limitsCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.limits;
  const empty: ResolvedLimits = { dailyMax: null, monthlyMax: null, singleMax: null };
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('system').doc('kyc_tier_limits').collection('rows')
        .where('tier', '==', tier)
        .where('currency_code', '==', currency)
        .get();
      const rows = snap.docs.map((d) => d.data() as { service: string; daily_max_minor: number | null; monthly_max_minor: number | null; max_single_minor: number | null });
      const pick = (field: 'daily_max_minor' | 'monthly_max_minor' | 'max_single_minor'): number | null => {
        const exact = rows.find((r) => r.service === service)?.[field];
        if (exact !== null && exact !== undefined) return Number(exact);
        const wild = rows.find((r) => r.service === '*')?.[field];
        return wild === null || wild === undefined ? null : Number(wild);
      };
      const limits: ResolvedLimits = { dailyMax: pick('daily_max_minor'), monthlyMax: pick('monthly_max_minor'), singleMax: pick('max_single_minor') };
      limitsCache.set(key, { limits, expires: Date.now() + 60_000 });
      return limits;
    }
  } catch {
    return empty;
  }
  return empty;
}

const DEBIT_HINTS = ['debit', 'transfer_sent', 'transfer', 'payout', 'withdraw', 'purchase', 'payment', 'spend', 'convert', 'fx_'];
const CREDIT_HINTS = ['received', 'credit', 'refund', 'topup'];

function isSpendType(type: unknown): boolean {
  const t = String(type ?? '').toLowerCase();
  if (!t) return false;
  if (CREDIT_HINTS.some((h) => t.includes(h))) return false;
  return DEBIT_HINTS.some((h) => t.includes(h));
}

function docTime(v: unknown): number {
  const d = v as { toDate?: () => Date } | null;
  if (d && typeof d.toDate === 'function') return d.toDate().getTime();
  const t = new Date(v as string).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** Bounded spend scan: user's debit-side completed volume per window. */
export async function spendSince(uid: string, currency: string, sinceMs: number): Promise<number> {
  try {
    const db = getDb();
    if (!db) return 0;
    const snap = await db.collection('transactions').where('userId', '==', uid).orderBy('createdAt', 'desc').limit(500).get()
      .catch(() => null);
    if (!snap) return 0;
    let total = 0;
    for (const doc of snap.docs) {
      const v = doc.data();
      const ts = Math.max(docTime(v.createdAt), docTime(v.transactionDate), docTime(v.orderDate));
      if (ts < sinceMs) break; // desc order → done
      if (!isSpendType(v.type)) continue;
      if ((v.status ?? 'completed') !== 'completed') continue;
      const cur = String(v.currency ?? v.currencyCode ?? 'XAF').toUpperCase();
      if (cur !== currency.toUpperCase()) continue;
      total += Number(v.amountMinor ?? v.amount ?? 0);
    }
    return total;
  } catch {
    return 0; // fail open on telemetry outage (tier check still enforced)
  }
}

export interface GateCheck {
  uid: string;
  service: KycGateService;
  /** Integer minor units in `currency`. */
  amountMinor: number;
  currency?: string;
  /** 'in' = top-up/credit (tier + single-max only, no spend burn). */
  direction?: 'in' | 'out';
  /** Override the service minimum (e.g. international convert → tier 2). */
  minTierOverride?: number;
}

export async function requireKycTier(check: GateCheck): Promise<{ tier: number; limits: ResolvedLimits }> {
  const currency = (check.currency ?? 'XAF').toUpperCase();
  const amountMinor = Math.round(check.amountMinor);
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) throw new KycGateError('KYC_LIMIT_SINGLE', 'Invalid amount.', 400);

  let profile;
  try {
    profile = await ensureProfile(check.uid);
  } catch {
    // Store/provider outage is UNAVAILABLE (503, retryable) — never confused
    // with "not verified", and never a silent lockout.
    throw new KycGateError('KYC_UNAVAILABLE', 'Verification status is temporarily unavailable. Please try again.', 503);
  }
  const minTier = check.minTierOverride ?? (await minTierFor(check.service));
  if (profile.tier < minTier) {
    throw new KycGateError(
      'KYC_TIER_REQUIRED',
      `This action needs identity tier ${minTier}. Verify your identity to continue.`,
      403,
      minTier,
      profile.tier,
    );
  }

  const limits = await limitsFor(profile.tier, currency, check.service);
  if (limits.singleMax !== null && amountMinor > limits.singleMax) {
    throw new KycGateError('KYC_LIMIT_SINGLE', `Amount exceeds the single-transaction limit for your tier.`, 422);
  }
  if (check.direction === 'in') return { tier: profile.tier, limits };

  const now = Date.now();
  if (limits.dailyMax !== null) {
    const spent = await spendSince(check.uid, currency, now - 86_400_000);
    if (spent + amountMinor > limits.dailyMax) {
      throw new KycGateError('KYC_LIMIT_DAILY', 'Daily limit for your tier reached.', 422);
    }
  }
  if (limits.monthlyMax !== null) {
    const spent = await spendSince(check.uid, currency, now - 30 * 86_400_000);
    if (spent + amountMinor > limits.monthlyMax) {
      throw new KycGateError('KYC_LIMIT_MONTHLY', 'Monthly limit for your tier reached.', 422);
    }
  }
  return { tier: profile.tier, limits };
}
