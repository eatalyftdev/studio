/**
 * EataLyft PayCore — Fapshi Provider Implementation (backward-compatible wrapper).
 *
 * Re-exports the FapshiProvider from fapshi-provider.ts and adds
 * backward-compatible method names (create_collection, create_payout,
 * get_payment_status) for existing callers during the migration period.
 *
 * New code should import directly from '@/lib/payments/providers/fapshi-provider'
 * and use the PaymentProvider interface (initiate, check, deposit, verifyWebhook).
 */
import { fapshiProvider, FapshiProvider, mapFapshiStatus, fapshiBaseUrl, verifyFapshiWebhookSecret } from './fapshi-provider';
import type { PaymentProviderInitInput, PaymentProviderResult } from '../types';

/** Backward-compatible: create_collection → initiate. */
export async function create_collection(input: PaymentProviderInitInput): Promise<PaymentProviderResult> {
  return fapshiProvider.initiate(input);
}

/** Backward-compatible: create_payout → deposit. */
export async function create_payout(input: PaymentProviderInitInput): Promise<PaymentProviderResult> {
  return fapshiProvider.deposit(input);
}

/** Backward-compatible: get_payment_status → check. */
export async function get_payment_status(reference: string): Promise<PaymentProviderResult> {
  return fapshiProvider.check(reference);
}

/** Backward-compatible: verify_webhook → verifyWebhook. */
export async function verify_webhook(service: 'collections' | 'disbursements', rawBody: string, signature: string | null): Promise<any> {
  // Build a minimal Headers-like object from the signature header
  const headers = new Headers();
  if (signature) headers.set('x-wh-secret', signature);
  const check = fapshiProvider.verifyWebhook(rawBody, headers);
  return {
    valid: check.ok,
    eventType: check.ok ? 'collection' : undefined,
    providerTransactionId: check.internalReference,
    externalReference: check.internalReference,
    reason: check.reason,
  };
}

export { fapshiProvider, FapshiProvider, mapFapshiStatus, fapshiBaseUrl, verifyFapshiWebhookSecret };
export default fapshiProvider;
