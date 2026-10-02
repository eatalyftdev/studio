/**
 * EataLyft Payments — MeSomb Provider Adapter
 *
 * First payment provider behind the adapter seam. Wraps the in-system
 * `@hachther/mesomb` SDK service (collect / deposit / check) so route
 * handlers never touch the SDK directly and future providers are additive.
 *
 * `initiate` = collect (charge the payer's handset, USSD prompt). Deposits
 * (payouts to a receiver) are exposed via the optional `deposit` hook so
 * payout features (winnings, refunds, withdraw-to-momo) stay provider-agnostic.
 */
import { collect, deposit, checkStatus, isMeSombConfigured } from '@/lib/mesomb-service';
import type { NativePaymentResponse } from '@/lib/mesomb-service';
import { buildPaymentReference } from '../reference';
import type { PaymentProvider, PaymentProviderInitInput, PaymentProviderResult } from '../types';

/** Normalize the service response into the provider result shape. */
function mapResult(res: NativePaymentResponse): PaymentProviderResult {
  const raw = (res.status || '').toUpperCase();
  const status = raw === 'SUCCESS' || raw === 'SUCCESSFUL' || raw === 'COMPLETED'
    ? 'SUCCESS'
    : raw === 'FAILED' || raw === 'FAIL' || raw === 'ERROR' || raw === 'CANCELLED' || raw === 'EXPIRED'
      ? 'FAILED'
      : 'PENDING';
  return { ...res, status };
}

export const mesombProvider: PaymentProvider = {
  id: 'mesomb',
  label: 'MeSomb (MTN / Orange Mobile Money)',
  countries: ['CM'],
  ready: () => isMeSombConfigured(),

  supports: (input) => ['MTN', 'ORANGE'].includes(input.service),

  async initiate(input: PaymentProviderInitInput): Promise<PaymentProviderResult> {
    if (input.service !== 'MTN' && input.service !== 'ORANGE') {
      return { success: false, error: 'UNSUPPORTED_SERVICE', message: `MeSomb does not support: ${input.service}` };
    }
    const res = await collect({
      phone: input.phone || '',
      amount: input.amount,
      service: input.service,
      type: input.type,
      userId: input.userId,
      trxID: input.reference || buildPaymentReference({
        serviceType: input.serviceCode || input.type,
        agencySlug: input.agencySlug,
        branchSlug: input.branchSlug,
        uniqueId: `${input.userId}-${Date.now()}`,
      }),
      mode: input.mode ?? 'asynchronous',
      customer: input.customer,
    });
    return mapResult(res);
  },

  async deposit(input: PaymentProviderInitInput): Promise<PaymentProviderResult> {
    if (input.service !== 'MTN' && input.service !== 'ORANGE') {
      return { success: false, error: 'UNSUPPORTED_SERVICE', message: `MeSomb does not support: ${input.service}` };
    }
    return mapResult(await deposit({
      phone: input.phone || '',
      amount: input.amount,
      service: input.service,
      userId: input.userId,
      trxID: input.reference,
    }));
  },

  async check(reference: string) {
    return mapResult(await checkStatus(reference));
  },
};