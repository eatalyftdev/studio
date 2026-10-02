/**
 * EataLyft Payments — Notch Pay Provider Adapter (primary).
 *
 * Single gateway for MTN / Orange / CARD / WALLET. Wraps the in-system
 * fetch service in `@/lib/notchpay-service` so route handlers never touch
 * HTTP details directly.
 */
import {
  initializePayment,
  chargeMobileMoney,
  retrievePayment,
  sendTransfer,
  isNotchConfigured,
  verifyNotchSignature,
} from '@/lib/notchpay-service';
import { buildPaymentReference } from '../reference';
import type { PaymentProvider, PaymentProviderInitInput, PaymentProviderResult } from '../types';

function toE164(phone: string | undefined): string | undefined {
  if (!phone) return undefined;
  const digits = String(phone).replace(/\D/g, '');
  if (!digits) return undefined;
  if (digits.startsWith('237')) return `+${digits}`;
  if (digits.length === 9 && digits.startsWith('6')) return `+237${digits}`;
  return digits.startsWith('+') ? digits : `+${digits}`;
}

export function notchChannelFor(service: string): string | null {
  const s = (service || '').toUpperCase().trim();
  if (s === 'MTN' || s === 'CM.MTN') return 'cm.mtn';
  if (s === 'ORANGE' || s === 'CM.ORANGE') return 'cm.orange';
  if (s === 'MOBILE' || s === 'CM.MOBILE' || s === 'MOMO') return 'cm.mobile';
  return null; // CARD / WALLET use hosted checkout only
}

function mapStatus(s: string): 'PENDING' | 'SUCCESS' | 'FAILED' {
  const v = (s || '').toLowerCase();
  if (v === 'success') return 'SUCCESS';
  if (v === 'failed') return 'FAILED';
  return 'PENDING';
}

export const notchpayProvider: PaymentProvider = {
  id: 'notchpay',
  label: 'Notch Pay (MTN / Orange / Card / Wallet)',
  countries: ['CM'],
  ready: () => {
    try { return isNotchConfigured(); } catch { return false; }
  },
  supports: (input) => {
    const s = (input.service || '').toUpperCase().trim();
    return ['MTN', 'ORANGE', 'CARD', 'WALLET', 'MOBILE', 'MOMO', 'CM.MTN', 'CM.ORANGE', 'CM.MOBILE'].includes(s);
  },
  async initiate(input: PaymentProviderInitInput): Promise<PaymentProviderResult> {
    const reference = input.reference || buildPaymentReference({
      serviceType: input.serviceCode || input.type,
      agencySlug: input.agencySlug,
      branchSlug: input.branchSlug,
      uniqueId: `${input.userId}-${Date.now()}`,
    });
    const phone = toE164(input.phone);
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '');
    const init = await initializePayment({
      trxID: reference,
      amount: Math.round(input.amount),
      currency: 'XAF',
      email: input.customer?.email,
      phone,
      name: [input.customer?.firstName, input.customer?.lastName].filter(Boolean).join(' ') || undefined,
      description: `${input.type || 'Wallet'} ${reference}`,
      callbackUrl: baseUrl ? `${baseUrl}/payment/return?trxID=${encodeURIComponent(reference)}` : undefined,
      metadata: {
        serviceType: input.type,
        serviceCode: input.serviceCode ?? null,
        userId: input.userId,
        agencyId: input.agencyId ?? null,
        agencySlug: input.agencySlug ?? null,
        branchId: input.branchId ?? null,
        branchSlug: input.branchSlug ?? null,
      },
    });
    if (!init.ok) {
      return { success: false, error: 'INIT_FAILED', message: 'Payment could not be initialised.', reference, raw: init.raw };
    }
    const notchReference = init.notchReference || (init.transaction as any)?.reference || null;
    // Native mobile-money push (no redirect) when a handset number is present.
    const channel = notchChannelFor(input.service);
    if (channel && phone && notchReference) {
      const charge = await chargeMobileMoney(notchReference, channel, phone);
      return {
        success: charge.ok,
        providerRef: notchReference,
        reference,
        status: mapStatus(charge.status),
        message: charge.ok ? 'Confirm the prompt on your handset.' : 'Mobile-money charge rejected.',
        authorizationUrl: init.authorizationUrl,
        notchReference,
        raw: { init: init.raw, charge: charge.raw },
      } as PaymentProviderResult & { authorizationUrl?: string; notchReference?: string | null };
    }
    return {
      success: true,
      providerRef: notchReference,
      reference,
      status: 'PENDING',
      message: 'Open the secure checkout to complete payment.',
      authorizationUrl: init.authorizationUrl,
      notchReference,
      raw: init.raw,
    } as PaymentProviderResult & { authorizationUrl?: string; notchReference?: string | null };
  },
  async deposit(input: PaymentProviderInitInput): Promise<PaymentProviderResult> {
    const channel = notchChannelFor(input.service);
    if (!channel) return { success: false, error: 'UNSUPPORTED_SERVICE', message: `Payouts support MTN/Orange only: ${input.service}` };
    const phone = toE164(input.phone);
    if (!phone) return { success: false, error: 'INVALID_PHONE', message: 'Valid payout phone required.' };
    const r = await sendTransfer({
      trxID: input.reference || buildPaymentReference({
        serviceType: input.serviceCode || input.type || 'Wallet',
        agencySlug: input.agencySlug,
        branchSlug: input.branchSlug,
        uniqueId: `${input.userId}-${Date.now()}`,
      }),
      amount: Math.round(input.amount),
      currency: 'XAF',
      channel,
      name: [input.customer?.firstName, input.customer?.lastName].filter(Boolean).join(' ') || input.userId,
      phone,
      description: `Payout ${input.type || ''}`.trim(),
    });
    return { success: r.ok, providerRef: (r.transfer as any)?.reference || null, reference: input.reference, status: mapStatus(r.status), raw: r.raw };
  },
  async check(reference: string) {
    const r = await retrievePayment(reference);
    if (!r.ok) return { success: false, error: 'CHECK_FAILED', message: 'Status check failed', reference };
    return { success: true, providerRef: (r.transaction as any)?.reference || reference, reference, status: mapStatus(r.status), raw: r.raw };
  },
  verifyWebhook: (rawBody: string, headers: Headers) => {
    const sig = headers.get('x-notch-signature');
    const hashKey = process.env.NOTCHPAY_WEBHOOK_HASH || '';
    if (!rawBody) return { ok: false, reason: 'Empty raw request body', rawBody };
    if (!hashKey) return { ok: false, reason: 'NOTCHPAY_WEBHOOK_HASH not configured', rawBody };
    if (!sig) return { ok: false, reason: 'Missing x-notch-signature header', rawBody };
    const ok = verifyNotchSignature(rawBody, sig, hashKey);
    return ok ? { ok: true, reason: 'ok', rawBody } : { ok: false, reason: 'Signature mismatch', rawBody };
  },
};
