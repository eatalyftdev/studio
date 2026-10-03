/**
 * @fileOverview Universal Payment Initiation Bridge (Notch Pay — single gateway).
 */
import { apiClient } from '@/lib/api-client';

export type PaymentInitiationData = {
  paymentRequestId: string;
  userId: string;
  amount: number;
  phoneNumber?: string;
  service: 'MTN' | 'ORANGE' | 'CARD' | 'WALLET' | string;
  serviceType: string;
  missionId: string;
  token?: string;
  method?: 'mtn' | 'orange' | 'card' | string;
  /** Agency context for the unified reference (EATALYFT-<SVC>-<AGENCY>-<BRANCH>-<ID>). */
  agencyId?: string | null;
  agencySlug?: string | null;
  /** Branch / station context for the unified reference. */
  branchId?: string | null;
  branchSlug?: string | null;
};

export type PaymentInitiationResult = {
  success: true;
  /** Prefixed reconciliation key — e.g. "EATALYFT-RIDE-<id>".
   *  Listen on Firestore `payments/{trxID}` for the final status. */
  trxID: string;
  /** Hosted-checkout URL for card/wallet (open in-app browser; callback polls server truth). */
  authorizationUrl?: string | null;
  data: Record<string, any>;
};

export type PaymentErrorReason =
  | 'INSUFFICIENT_FUNDS'
  | 'USER_CANCELLED'
  | 'NETWORK_ERROR'
  | 'MICROSERVICE_ERROR'
  | 'AUTH_ERROR'
  | 'INVALID_PHONE'
  | 'TIMEOUT'
  | 'GATEWAY_BLOCKED'
  | 'DUPLICATE_PAYMENT'
  | 'CONFIGURATION_ERROR'
  | 'UNKNOWN';

export const PAYMENT_ERROR_MESSAGES: Record<PaymentErrorReason, string> = {
  INSUFFICIENT_FUNDS: 'Payment failed: insufficient balance. Please top up your mobile money account.',
  USER_CANCELLED: 'Payment cancelled. You can try again or use a different payment method.',
  NETWORK_ERROR: 'Network error. Please check your connection and try again.',
  MICROSERVICE_ERROR: 'Payment could not be processed. Please try again later.',
  AUTH_ERROR: 'Session expired. Please sign in again and retry.',
  INVALID_PHONE: 'Invalid phone number. Please verify the number and try again.',
  TIMEOUT: 'Payment timed out. The USSD session may have expired — please try again.',
  GATEWAY_BLOCKED: 'The payment gateway is temporarily unavailable. No payment was completed. Please wait a few minutes and try again, or use another payment method.',
  DUPLICATE_PAYMENT: 'This payment was already settled successfully.',
  CONFIGURATION_ERROR: 'Payments are temporarily unavailable. Please try again later.',
  UNKNOWN: 'An unexpected error occurred. Please try again.',
};

export class PaymentError extends Error {
  public readonly reason: PaymentErrorReason;
  public readonly userMessage: string;

  constructor(reason: PaymentErrorReason, rawMessage?: string) {
    const userMessage = PAYMENT_ERROR_MESSAGES[reason];
    super(rawMessage || userMessage);
    this.name = 'PaymentError';
    this.reason = reason;
    this.userMessage = userMessage;
  }
}

function classifyError(errorText: string): PaymentErrorReason {
  const msg = (errorText || '').toLowerCase();
  if (msg.includes('insufficient') || msg.includes('balance') || msg.includes('low balance')) {
    return 'INSUFFICIENT_FUNDS';
  }
  // An abandoned USSD prompt (cancelled or expired at the handset) is a user
  // cancellation. Previously `includes('cancel')` alone matched ANY string
  // containing "cancel" — including "cancelled: timeout", "cancelled: network
  // error", or a terse "Transaction cancelled" from a low-balance rejection —
  // and stole the more specific classifications below.
  if (msg.includes('ussd') && (msg.includes('cancel') || msg.includes('timeout'))) {
    return 'USER_CANCELLED';
  }
  if (msg.includes('timed out') || msg.includes('timeout')) {
    return 'TIMEOUT';
  }
  if (msg.includes('network') || msg.includes('unreachable') || msg.includes('fetch failed') || msg.includes('econnrefused')) {
    return 'NETWORK_ERROR';
  }
  if (msg.includes('gateway_blocked') || msg.includes('cloudflare') || msg.includes('challenge') || msg.includes('gateway blocked')) {
    return 'GATEWAY_BLOCKED';
  }
  if (msg.includes('unauthorized') || msg.includes('auth') || msg.includes('token')) {
    return 'AUTH_ERROR';
  }
  if (msg.includes('phone') || msg.includes('invalid number')) {
    return 'INVALID_PHONE';
  }
  if (msg.includes('already settled') || msg.includes('duplicate')) {
    return 'DUPLICATE_PAYMENT';
  }
  if (msg.includes('microservice') || msg.includes('gateway') || msg.includes('blocked')) {
    return 'MICROSERVICE_ERROR';
  }
  // Last resort: a bare "cancel" with no more specific cause is still a user
  // cancellation. Keeping it last ensures specific reasons win.
  if (msg.includes('cancel')) {
    return 'USER_CANCELLED';
  }
  return 'UNKNOWN';
}

/**
 * Dispatches a payment initiation request to the internal Next.js Route Handler,
 * which routes it to Notch Pay (MTN/Orange handset push; card via hosted page).
 *
 * Throws a PaymentError with a structured reason code and user-friendly message
 * on any failure. Never triggers a sign-out on payment failure.
 */
export async function initiateRailwayPayment(data: PaymentInitiationData) {
  console.log(`[NotchPay Bridge] Routing ${data.serviceType} settlement: ${data.amount} XAF via ${data.service}`);

  let response: Response;
  try {
    response = await apiClient('/api/payments/initiate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(data.token ? { Authorization: `Bearer ${data.token}` } : {}),
      },
      body: JSON.stringify({
        paymentRequestId: data.paymentRequestId,
        phoneNumber: data.phoneNumber,
        service: data.service,
        method: data.method,
        agencyId: data.agencyId ?? null,
        agencySlug: data.agencySlug ?? null,
        branchId: data.branchId ?? null,
        branchSlug: data.branchSlug ?? null,
      }),
    });
  } catch (networkErr: any) {
    const reason: PaymentErrorReason = classifyError(networkErr?.message || '');
    console.error('[NotchPay Bridge] Network failure:', networkErr?.message);
    throw new PaymentError(reason === 'UNKNOWN' ? 'NETWORK_ERROR' : reason, networkErr?.message);
  }

  let result: any;
  try {
    result = await response.json();
  } catch {
    throw new PaymentError('MICROSERVICE_ERROR', 'Malformed gateway response');
  }

  if (!response.ok) {
    const rawError: string = result?.reason || result?.error || result?.detail || result?.message || 'Gateway handshake rejected.';
    const reason: PaymentErrorReason = (result?.reason as PaymentErrorReason) || classifyError(rawError);
    console.error('[NotchPay Bridge] Payment rejected:', rawError);
    throw new PaymentError(reason, rawError);
  }

  return {
    success: true,
    trxID: (result?.trxID || result?.reference || '') as string,
    authorizationUrl: (result?.authorizationUrl as string) || null,
    data: result,
  } satisfies PaymentInitiationResult;
}
