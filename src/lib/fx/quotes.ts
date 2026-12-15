/**
 * EataLyft FX — Signed Quotes (Phase 2)
 *
 * POST /api/fx/quote converts an integer-minor amount at the current customer
 * rate (market minus spread, minus fixed fee) and returns a short-lived
 * HMAC-signed quote. Downstream flows (Phase 4 wallets) verify the signature
 * and expiry before debiting — quotes can never be forged or replayed past
 * their TTL.
 *
 * Stale-rate guard: quotes are refused when the underlying rate is older
 * than `fx_stale_after_seconds` (default 1h) so users never convert on
 * dead market data.
 */
import { createHmac, randomUUID } from 'node:crypto';
import {
  cacheQuote,
  cacheQuoteAs,
  decimalsFor,
  loadCachedQuote,
  loadCurrentRates,
  loadFxCatalog,
  loadFxConfig,
  loadMargin,
} from './store';
import type { FxQuoteErrorCode, SignedFxQuote } from './types';

export interface QuoteRequest {
  from: string;
  to: string;
  amountMinor: number;
  idempotencyKey?: string;
}

export class FxQuoteError extends Error {
  code: FxQuoteErrorCode;
  constructor(code: FxQuoteErrorCode, message: string) {
    super(message);
    this.name = 'FxQuoteError';
    this.code = code;
  }
}

function quoteSecret(): string {
  const secret = process.env.FX_QUOTE_SECRET?.trim() || process.env.ADMIN_SECRET?.trim();
  if (!secret) throw new FxQuoteError('QUOTE_NOT_CONFIGURED', 'Quote signing is not configured on this server.');
  return secret;
}

function canonicalPayload(q: Omit<SignedFxQuote, 'signature'>): string {
  return [q.quoteId, q.from, q.to, q.amountMinor, q.quotedMinor, q.rateUsed, q.expiresAt].join('|');
}

export function signQuotePayload(q: Omit<SignedFxQuote, 'signature'>, secret: string): string {
  return createHmac('sha256', secret).update(canonicalPayload(q)).digest('hex');
}

const CODE_RE = /^[A-Z]{3}$/;

/** Hard cap: every signed quote lives at most 20 seconds (strict). */
export const FX_QUOTE_TTL_SECONDS = 20;

export async function getSignedQuote(req: QuoteRequest): Promise<SignedFxQuote> {
  const from = req.from?.toUpperCase().trim();
  const to = req.to?.toUpperCase().trim();
  const config = await loadFxConfig();

  if (!from || !CODE_RE.test(from) || !to || !CODE_RE.test(to)) {
    throw new FxQuoteError('UNKNOWN_CURRENCY', 'Currency codes must be ISO 4217 (3 letters).');
  }
  if (from === to) throw new FxQuoteError('INVALID_AMOUNT', 'Source and target currencies must differ.');
  if (!Number.isInteger(req.amountMinor) || req.amountMinor <= 0) {
    throw new FxQuoteError('INVALID_AMOUNT', 'amountMinor must be a positive integer (minor units).');
  }

  // Idempotency: same key + unexpired → same quote.
  if (req.idempotencyKey) {
    const prior = await loadCachedQuote(`idem:${req.idempotencyKey}`);
    if (prior && new Date(prior.expiresAt).getTime() > Date.now()) return prior;
  }

  const catalog = await loadFxCatalog();
  if (catalog.size > 0 && (!catalog.has(from) || !catalog.has(to))) {
    throw new FxQuoteError('UNKNOWN_CURRENCY', `Unsupported currency pair: ${from}→${to}.`);
  }

  const rates = await loadCurrentRates();
  const point = rates.find((p) => p.base === from && p.quote === to);
  if (!point || !(point.rate > 0)) {
    throw new FxQuoteError('RATE_UNAVAILABLE', `No current rate for ${from}→${to}.`);
  }
  const ageSec = (Date.now() - new Date(point.fetchedAt).getTime()) / 1000;
  if (ageSec > config.staleAfterSeconds) {
    throw new FxQuoteError('STALE_RATES', `Rate for ${from}→${to} is stale (last refresh ${point.fetchedAt}).`);
  }

  const margin = await loadMargin(from, to);
  const marketRate = point.rate;
  const customerRate = marketRate * (1 - margin.spreadPercent / 100);
  if (!(customerRate > 0)) throw new FxQuoteError('RATE_UNAVAILABLE', 'Spread configuration zeroes the rate.');

  const decFrom = decimalsFor(catalog, from);
  const decTo = decimalsFor(catalog, to);
  const grossMinor = Math.round((req.amountMinor / 10 ** decFrom) * customerRate * 10 ** decTo);
  const quotedMinor = grossMinor - margin.fixedFeeMinor;
  if (quotedMinor <= 0) {
    throw new FxQuoteError('BELOW_MINIMUM', 'Amount is below the convertible minimum after fees.');
  }
  if (margin.minQuoteMinor !== null && quotedMinor < margin.minQuoteMinor) {
    throw new FxQuoteError('BELOW_MINIMUM', `Quote below the ${to} minimum for this pair.`);
  }
  if (margin.maxQuoteMinor !== null && quotedMinor > margin.maxQuoteMinor) {
    throw new FxQuoteError('LIMIT_EXCEEDED', `Quote exceeds the ${to} maximum for this pair.`);
  }

  const quoteId = randomUUID();
  const ttlSeconds = Math.min(config.quoteTtlSeconds, FX_QUOTE_TTL_SECONDS);
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  const unsigned = {
    quoteId,
    from,
    to,
    amountMinor: req.amountMinor,
    quotedMinor,
    rateUsed: customerRate,
    marketRate,
    spreadPercent: margin.spreadPercent,
    fixedFeeMinor: margin.fixedFeeMinor,
    expiresAt,
  };
  const signature = signQuotePayload(unsigned, quoteSecret());
  const quote: SignedFxQuote = { ...unsigned, signature };

  await cacheQuote(quote, ttlSeconds);
  if (req.idempotencyKey) await cacheQuoteAs(`idem:${req.idempotencyKey}`, quote, ttlSeconds);
  return quote;
}

export function verifySignedQuote(quote: SignedFxQuote): { valid: boolean; reason?: string } {
  try {
    const secret = quoteSecret();
    const { signature, ...unsigned } = quote;
    const expected = signQuotePayload(unsigned, secret);
    if (signature.length !== expected.length) return { valid: false, reason: 'BAD_SIGNATURE' };
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    if (diff !== 0) return { valid: false, reason: 'BAD_SIGNATURE' };
    if (new Date(quote.expiresAt).getTime() <= Date.now()) return { valid: false, reason: 'EXPIRED' };
    return { valid: true };
  } catch {
    return { valid: false, reason: 'QUOTE_NOT_CONFIGURED' };
  }
}

export async function loadQuoteById(quoteId: string): Promise<SignedFxQuote | null> {
  return loadCachedQuote(quoteId);
}
