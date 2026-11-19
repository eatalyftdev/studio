/**
 * EataLyft PayCore — Fapshi Provider Abstraction
 *
 * Unified provider interface separating Collections and Disbursements
 * per SPEC §2. Implements the PaymentProvider interface from types.ts.
 *
 * Architecture (per SPEC §2):
 *   FapshiProvider internally separates FapshiCollectionsClient and
 *   FapshiDisbursementClient to allow future StripeProvider or CardProvider
 *   plug-ins.
 *
 * Environment (per SPEC §5):
 *   FAPSHI_ENV (sandbox | live)
 *   FAPSHI_COLLECT_API_USER, FAPSHI_COLLECT_API_KEY
 *   FAPSHI_PAYOUT_API_USER, FAPSHI_PAYOUT_API_KEY
 *   FAPSHI_WEBHOOK_SECRET
 *   PAYMENT_PROVIDER (= fapshi)
 *
 * Fapshi API facts (verified against docs.fapshi.com):
 *  - Two services: Collections (inbound) and Disbursements (outbound).
 *  - Each service has its own API user + API key, sent as `apiuser` and
 *    `apikey` headers.
 *  - Sandbox base: https://sandbox.fapshi.com
 *  - Live base: https://live.fapshi.com
 *  - Currency: XAF only. Minimum payment: 100 XAF.
 *  - Collection fee: 3% of the amount.
 *  - Two ways to collect: Initiate Pay (hosted checkout link, expires 24h)
 *    and Direct Pay (phone prompt, final state SUCCESSFUL or FAILED,
 *    cannot be cancelled/expired).
 *  - Statuses: CREATED, PENDING, SUCCESSFUL, FAILED, EXPIRED.
 *  - No idempotency support — we dedupe via our own payment_attempts table.
 *  - Webhooks: one attempt only, authenticated by static secret in
 *    `x-wh-secret` header (not a signature). Confirm status via API before acting.
 *  - GET /payment-status/{transId} is rate-limited (6 requests per minute
 *    per transaction id).
 *  - No refund endpoint — refund is a payout from the payout service.
 *  - Payouts: min 100, max 500,000 XAF per payout. Payout balance separate
 *    from collection balance.
 *  - IP whitelisting exists but must NOT be used on Vercel (dynamic egress).
 *  - Fapshi does not onboard payment aggregators — EataLyft must confirm
 *    its model (merchant of record, partner payouts).
 */
import type { PaymentProvider, PaymentProviderInitInput, PaymentProviderResult, TransferInstruction, TransferResult } from '../types';
import { buildPaymentReference } from '../reference';
import { createHash, timingSafeEqual } from 'node:crypto';

export type PaymentEnvironment = 'sandbox' | 'live';

/** Fapshi statuses → our canonical states. */
export function mapFapshiStatus(s: string | null | undefined): 'PENDING' | 'SUCCESS' | 'FAILED' {
  const v = (s || '').toUpperCase().trim();
  if (v === 'SUCCESSFUL' || v === 'SUCCESS' || v === 'COMPLETED' || v === 'PAID') return 'SUCCESS';
  if (v === 'FAILED' || v === 'FAIL' || v === 'ERROR' || v === 'CANCELLED' || v === 'EXPIRED' || v === 'REJECTED') return 'FAILED';
  return 'PENDING'; // CREATED, PENDING, and anything unknown → PENDING
}

export function fapshiBaseUrl(env: PaymentEnvironment): string {
  return env === 'sandbox' ? 'https://sandbox.fapshi.com' : 'https://live.fapshi.com';
}

export interface FapshiProviderConfig {
  env: PaymentEnvironment;
  collect: {
    apiUser: string;
    apiKey: string;
  };
  payout: {
    apiUser: string;
    apiKey: string;
  };
  webhookSecret: string;
  fees: {
    eatalyftFeeRate: number;
    providerCollectionFeeRate: number;
    providerDisbursementFeeRate: number;
  };
}

/**
 * Build the Fapshi API headers for a given service.
 * Headers are `apiuser` and `apikey` (lowercase, per Fapshi docs).
 */
function fapshiHeaders(config: FapshiProviderConfig, service: 'collect' | 'payout'): Record<string, string> {
  const svc = service === 'collect' ? config.collect : config.payout;
  return {
    'Content-Type': 'application/json',
    apiuser: svc.apiUser,
    apikey: svc.apiKey,
  };
}

/** Constant-time comparison of the x-wh-secret webhook secret. */
export function verifyFapshiWebhookSecret(secret: string | null | undefined, configured: string): boolean {
  if (!secret || !configured) return false;
  try {
    const a = Buffer.from(secret, 'utf8');
    const b = Buffer.from(configured, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Hash a raw body for dedup when no event id is present. */
function bodyEventId(provider: string, rawBody: string): string {
  const h = createHash('sha256').update(rawBody, 'utf8').digest('hex');
  return `body:${h}`;
}

export class FapshiProvider implements PaymentProvider {
  readonly id = 'fapshi';
  readonly label = 'Fapshi (MTN / Orange Mobile Money)';
  readonly countries = ['CM'];
  private config!: FapshiProviderConfig;

  constructor() {
    this.refreshConfig();
  }

  /** Re-read env at call time so tests and runtime both see live config. */
  refreshConfig(): void {
    const env = (process.env.FAPSHI_ENV || process.env.FAPSHI_ENVIRONMENT || 'sandbox') as PaymentEnvironment;
    this.config = {
      env,
      collect: {
        apiUser: process.env.FAPSHI_COLLECT_API_USER || process.env.FAPSHI_COLLECTION_APIUSER || '',
        apiKey: process.env.FAPSHI_COLLECT_API_KEY || process.env.FAPSHI_COLLECTION_APIKEY || '',
      },
      payout: {
        apiUser: process.env.FAPSHI_PAYOUT_API_USER || process.env.FAPSHI_DISBURSEMENT_APIUSER || '',
        apiKey: process.env.FAPSHI_PAYOUT_API_KEY || process.env.FAPSHI_DISBURSEMENT_APIKEY || '',
      },
      webhookSecret: process.env.FAPSHI_WEBHOOK_SECRET || process.env.FAPSHI_COLLECTION_WEBHOOK_SECRET || process.env.FAPSHI_DISBURSEMENT_WEBHOOK_SECRET || '',
      fees: {
        eatalyftFeeRate: Number(process.env.EATALYFT_FEE_RATE || '0'),
        providerCollectionFeeRate: Number(process.env.FAPSHI_COLLECTION_FEE_RATE || '0.03'),
        providerDisbursementFeeRate: Number(process.env.FAPSHI_DISBURSEMENT_FEE_RATE || '0'),
      },
    };
  }

  ready(): boolean {
    this.refreshConfig();
    const c = this.config;
    return Boolean(
      c.collect.apiUser && c.collect.apiKey &&
      c.payout.apiUser && c.payout.apiKey &&
      c.webhookSecret
    );
  }

  supports(input: Pick<PaymentProviderInitInput, 'service' | 'type'>): boolean {
    const s = (input.service || '').toUpperCase().trim();
    // Fapshi supports MTN and Orange Mobile Money only. No cards.
    return s === 'MTN' || s === 'ORANGE' || s === 'CM.MTN' || s === 'CM.ORANGE' || s === 'MOBILE' || s === 'MOMO';
  }

  /** Normalize a Cameroonian phone to E.164 (+237XXXXXXXXXX). */
  private toE164(phone: string | undefined): string | undefined {
    if (!phone) return undefined;
    const digits = String(phone).replace(/\D/g, '');
    if (!digits) return undefined;
    if (digits.startsWith('237')) return `+${digits}`;
    if (digits.length === 9 && digits.startsWith('6')) return `+237${digits}`;
    return digits.startsWith('+') ? digits : `+${digits}`;
  }

  /** Direct Pay: phone number prompt via Fapshi collections. Final state SUCCESSFUL/FAILED. */
  private async directPay(input: PaymentProviderInitInput, reference: string): Promise<PaymentProviderResult> {
    const phone = this.toE164(input.phone);
    if (!phone) {
      return { success: false, error: 'INVALID_PHONE', message: 'Valid phone number required for Direct Pay.', reference };
    }

    const body = {
      externalId: reference,
      apiuser: this.config.collect.apiUser,
      apikey: this.config.collect.apiKey,
      amount: Math.round(input.amount),
      currency: 'XAF',
      phone,
      description: `${input.type || 'Wallet'} payment`,
      metadata: {
        userId: input.userId,
        service: input.service,
        type: input.type,
        reference,
        eatalyftFeeRate: this.config.fees.eatalyftFeeRate,
      },
    };

    const base = fapshiBaseUrl(this.config.env);
    let res: Response;
    let data: any;
    try {
      res = await fetch(`${base}/payments`, {
        method: 'POST',
        headers: fapshiHeaders(this.config, 'collect'),
        body: JSON.stringify(body),
      });
      data = await res.json().catch(() => ({}));
    } catch (err) {
      return { success: false, error: 'NETWORK_ERROR', message: 'Provider unreachable.', reference, raw: { error: (err as Error).message } };
    }

    if (!res.ok || !data.success) {
      return {
        success: false,
        error: 'INIT_FAILED',
        message: data.message || 'Direct Pay initiation failed.',
        reference,
        grossAmount: Math.round(input.amount),
        raw: data,
      };
    }

    return {
      success: true,
      providerRef: data.providerTransactionId || data.transId || data.reference || reference,
      reference,
      status: mapFapshiStatus(data.status),
      message: 'Confirm the prompt on your handset.',
      raw: data,
    };
  }

  /** Initiate Pay: hosted checkout link via Fapshi collections. */
  private async initiatePay(input: PaymentProviderInitInput, reference: string): Promise<PaymentProviderResult> {
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '');
    const body = {
      externalId: reference,
      apiuser: this.config.collect.apiUser,
      apikey: this.config.collect.apiKey,
      amount: Math.round(input.amount),
      currency: 'XAF',
      description: `${input.type || 'Wallet'} payment`,
      redirectUrl: baseUrl ? `${baseUrl}/payment/return?trxID=${encodeURIComponent(reference)}` : undefined,
      metadata: {
        userId: input.userId,
        service: input.service,
        type: input.type,
        reference,
        eatalyftFeeRate: this.config.fees.eatalyftFeeRate,
      },
    };

    const base = fapshiBaseUrl(this.config.env);
    let res: Response;
    let data: any;
    try {
      res = await fetch(`${base}/payments/initiate`, {
        method: 'POST',
        headers: fapshiHeaders(this.config, 'collect'),
        body: JSON.stringify(body),
      });
      data = await res.json().catch(() => ({}));
    } catch (err) {
      return { success: false, error: 'NETWORK_ERROR', message: 'Provider unreachable.', reference, raw: { error: (err as Error).message } };
    }

    if (!res.ok || !data.success) {
      return {
        success: false,
        error: 'INIT_FAILED',
        message: data.message || 'Initiate Pay initiation failed.',
        reference,
        grossAmount: Math.round(input.amount),
        raw: data,
      };
    }

    return {
      success: true,
      providerRef: data.providerTransactionId || data.transId || data.reference || reference,
      reference,
      status: 'PENDING',
      message: 'Open the secure checkout to complete payment.',
      authorizationUrl: data.authorizationUrl || data.checkoutUrl || data.paymentUrl || null,
      raw: data,
    };
  }

  async initiate(input: PaymentProviderInitInput): Promise<PaymentProviderResult> {
    const reference = input.reference || buildPaymentReference({
      serviceType: input.serviceCode || input.type,
      agencySlug: input.agencySlug,
      branchSlug: input.branchSlug,
      uniqueId: `${input.userId}-${Date.now()}`,
    });

    // Fapshi Direct Pay is primary; Initiate Pay is fallback when Direct Pay
    // is not activated or fails to start.
    const result = await this.directPay(input, reference);
    if (result.success || result.error === 'INVALID_PHONE') {
      return result;
    }
    // Direct Pay failed to start — fall back to Initiate Pay (hosted link).
    const fallback = await this.initiatePay(input, reference);
    if (fallback.success) {
      return { ...fallback, fallback: true, fallbackFrom: 'direct_pay', fallbackReason: result.error || 'direct_pay_failed' };
    }
    return { ...fallback, fallback: true, fallbackFrom: 'direct_pay', fallbackReason: result.error || 'direct_pay_failed' };
  }

  async deposit(input: PaymentProviderInitInput): Promise<PaymentProviderResult> {
    // Payout via Fapshi disbursements (wallet withdrawals / refunds to phone).
    const phone = this.toE164(input.phone);
    if (!phone) {
      return { success: false, error: 'INVALID_PHONE', message: 'Valid payout phone required.', reference: input.reference };
    }
    const s = (input.service || '').toUpperCase().trim();
    if (s !== 'MTN' && s !== 'ORANGE') {
      return { success: false, error: 'UNSUPPORTED_SERVICE', message: `Payouts support MTN/Orange only: ${input.service}` };
    }

    const reference = input.reference || buildPaymentReference({
      serviceType: input.serviceCode || input.type || 'Wallet',
      agencySlug: input.agencySlug,
      branchSlug: input.branchSlug,
      uniqueId: `${input.userId}-${Date.now()}`,
    });

    const body = {
      externalId: reference,
      apiuser: this.config.payout.apiUser,
      apikey: this.config.payout.apiKey,
      amount: Math.round(input.amount),
      currency: 'XAF',
      phone,
      description: `Payout ${input.type || ''}`.trim(),
      metadata: {
        userId: input.userId,
        service: input.service,
        type: input.type,
        reference,
      },
    };

    const base = fapshiBaseUrl(this.config.env);
    let res: Response;
    let data: any;
    try {
      res = await fetch(`${base}/disbursements/payments`, {
        method: 'POST',
        headers: fapshiHeaders(this.config, 'payout'),
        body: JSON.stringify(body),
      });
      data = await res.json().catch(() => ({}));
    } catch (err) {
      return { success: false, error: 'NETWORK_ERROR', message: 'Provider unreachable.', reference, raw: { error: (err as Error).message } };
    }

    if (!res.ok || !data.success) {
      return {
        success: false,
        error: 'INIT_FAILED',
        message: data.message || 'Payout initiation failed.',
        reference,
        grossAmount: Math.round(input.amount),
        raw: data,
      };
    }

    return {
      success: true,
      providerRef: data.providerTransactionId || data.transId || data.reference || reference,
      reference,
      status: mapFapshiStatus(data.status),
      message: 'Payout initiated.',
      raw: data,
    };
  }

  async check(reference: string): Promise<PaymentProviderResult> {
    // Look up by our own reference through the transactions endpoint,
    // then verify via GET /payment-status/{transId} (rate-limited).
    const base = fapshiBaseUrl(this.config.env);
    let data: any;
    try {
      const res = await fetch(`${base}/collections/transactions?externalReference=${encodeURIComponent(reference)}`, {
        headers: fapshiHeaders(this.config, 'collect'),
      });
      data = await res.json().catch(() => ({}));
    } catch (err) {
      return { success: false, error: 'CHECK_FAILED', message: 'Provider unreachable.', reference, raw: { error: (err as Error).message } };
    }

    const tx = data.transaction || data.payment || data;
    const providerTxId = tx?.transId || tx?.providerTransactionId || tx?.id || reference;
    let status = mapFapshiStatus(tx?.status);

    // Re-verify via payment-status endpoint for terminal-ish states
    // (respecting the 6 req/min per transId rate limit).
    if (status === 'PENDING') {
      try {
      const vres = await fetch(`${base}/payment-status/${encodeURIComponent(providerTxId)}`, {
        headers: fapshiHeaders(this.config, 'collect'),
      });
      const vdata = await vres.json().catch(() => ({}));
      if (vres.ok && vdata.status) {
        status = mapFapshiStatus(vdata.status);
        if (vdata.providerTransactionId) data.providerTransactionId = vdata.providerTransactionId;
      }
      } catch {
        // Best-effort re-verify; fall back to stored status.
      }
    }

    return {
      success: true,
      providerRef: providerTxId,
      reference,
      status,
      raw: data,
    };
  }

  async initiateTransfer(instruction: TransferInstruction): Promise<TransferResult> {
    return this.deposit({
      phone: instruction.destinationNumber,
      amount: instruction.amount,
      service: instruction.channel.toUpperCase().includes('ORANGE') ? 'ORANGE' : 'MTN',
      type: 'Withdrawal',
      userId: instruction.reference,
      reference: instruction.reference,
    }).then(r => ({
      success: r.success,
      providerRef: r.providerRef || null,
      reference: r.reference || instruction.reference,
      status: r.status || 'PENDING',
      message: r.message,
      error: r.error,
      raw: r.raw,
    }));
  }

  async verifyTransfer(providerRef: string): Promise<TransferResult> {
    // Verify a payout via the payment-status endpoint.
    const base = fapshiBaseUrl(this.config.env);
    let data: any;
    try {
      const res = await fetch(`${base}/disbursements/payment-status/${encodeURIComponent(providerRef)}`, {
        headers: fapshiHeaders(this.config, 'payout'),
      });
      data = await res.json().catch(() => ({}));
    } catch (err) {
      return { success: false, providerRef, reference: providerRef, status: 'PENDING', error: 'CHECK_FAILED', raw: { error: (err as Error).message } };
    }

    const tx = data.transaction || data.payment || data;
    return {
      success: true,
      providerRef: tx?.transId || tx?.id || providerRef,
      reference: providerRef,
      status: mapFapshiStatus(tx?.status),
      raw: data,
    };
  }

  /** Capabilities: methods, limits, features. */
  capabilities() {
    return {
      methods: ['MTN', 'ORANGE'],
      currencies: ['XAF'],
      minAmountMinor: 100, // 100 XAF minimum
      maxAmountMinor: 500_000_00, // 5,000,000 XAF max per collection
      cancellable: false, // Direct Pay cannot be cancelled
      hostedCheckout: true, // Initiate Pay supported
      payouts: true,
      payoutMinMinor: 100,
      payoutMaxMinor: 500_000,
      webhookRetry: false, // One attempt only
    };
  }

  /** Webhook signature verification (constant-time x-wh-secret comparison). */
  verifyWebhook(rawBody: string, headers: Headers): { ok: boolean; reason: string; eventId?: string | null; internalReference?: string | null } {
    const secret = headers.get('x-wh-secret');
    if (!this.config.webhookSecret) return { ok: false, reason: 'FAPSHI_WEBHOOK_SECRET not configured' };
    if (!secret) return { ok: false, reason: 'Missing x-wh-secret header' };
    if (!verifyFapshiWebhookSecret(secret, this.config.webhookSecret)) return { ok: false, reason: 'Webhook secret mismatch' };

    let parsed: any = null;
    try { parsed = JSON.parse(rawBody); } catch { return { ok: true, reason: 'ok', eventId: bodyEventId('fapshi', rawBody) }; }

    const eventId = parsed?.eventId || parsed?.id || bodyEventId('fapshi', rawBody);
    const internalReference = parsed?.externalReference || parsed?.reference || parsed?.trxID || null;
    return { ok: true, reason: 'ok', eventId, internalReference };
  }
}

export const fapshiProvider = new FapshiProvider();

/** True when Fapshi credentials are configured. */
export function isFapshiConfigured(): boolean {
  return fapshiProvider.ready();
}
