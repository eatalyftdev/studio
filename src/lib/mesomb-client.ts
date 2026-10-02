/**
 * @fileOverview EataLyft Payment Client — In-System Execution (monolith).
 * Central wrapper for all payment operations. MeSomb runs DIRECTLY inside the
 * Next.js server runtime via `@/lib/mesomb-service` (no external microservice).
 * Other providers (cards, deposits, remittances) plug in through the provider
 * adapter seam in `@/lib/payments/providers`.
 *
 * Set PAYMENT_SIMULATION=true in environment variables to simulate payments
 * without a live MeSomb connection (useful for development and testing).
 *
 * Phase 1 monolith: the retired `mesomb-microservice/` (EataPay) Express app
 * and its env vars (MESOMB_MICROSERVICE_URL, EATAPAY_INTERNAL_KEY,
 * MESOMB_SERVICE_KEY, USE_EXTERNAL_PAYMENT_SERVICE) were removed. There is no
 * external fallback — every operation executes in this process.
 *
 * IMPORTANT: The dispatch result tells us the payment was DISPATCHED, not
 * confirmed. Final status ALWAYS comes from the MeSomb webhook
 * (/api/webhook/mesomb). Never credit wallets based on this response.
 */

const IS_SIMULATION = process.env.PAYMENT_SIMULATION === 'true';

export type PaymentService = 'MTN' | 'ORANGE';

export type PaymentType =
  | 'Ride'
  | 'Food'
  | 'Parcel'
  | 'Wallet'
  | 'Nanny'
  | 'Handyman'
  | 'Bus'
  | 'Logistics';

export interface CollectPaymentCustomer {
  firstName?: string;
  lastName?: string;
  email?: string;
}

export interface CollectPaymentInput {
  phone: string;
  amount: number;
  service: PaymentService;
  type: PaymentType | string;
  userId: string;
  /** Prefixed reconciliation key — e.g. "EATALYFT-RIDE-<id>". REQUIRED for webhook reconciliation. */
  trxID?: string;
  mode?: 'synchronous' | 'asynchronous';
  customer?: CollectPaymentCustomer;
}

export interface DepositPaymentInput {
  phone: string;
  amount: number;
  service: PaymentService;
  userId: string;
}

export interface RefundPaymentInput {
  transactionId: string;
  amount?: number;
}

/** Normalized internal transaction status — never use raw MeSomb strings */
export type TransactionStatus = 'pending' | 'processing' | 'success' | 'failed';

export interface MicroservicePaymentResult {
  success: boolean;
  transactionId?: string;
  reference?: string;
  status?: string;
  /** Structured error code — NEVER show this string to users */
  error?: string;
  /** Raw message from gateway — NEVER show this string to users */
  message?: string;
  simulated?: boolean;
  [key: string]: any;
}

/**
 * Maps a raw MeSomb status string to our internal enum.
 * This is the ONLY place where external status strings are converted.
 */
export function normalizeTransactionStatus(rawStatus: string | undefined): TransactionStatus {
  const s = (rawStatus || '').toUpperCase().trim();
  if (['SUCCESS', 'SUCCESSFUL', 'COMPLETED', 'PAID'].includes(s)) return 'success';
  if (['FAILED', 'FAIL', 'ERROR', 'CANCELLED', 'EXPIRED'].includes(s)) return 'failed';
  if (['PROCESSING', 'PENDING'].includes(s)) return 'processing';
  return 'pending';
}

/**
 * Generates a simulated successful payment response.
 * ONLY used when PAYMENT_SIMULATION=true in environment.
 */
function simulatePaymentSuccess(input?: object): MicroservicePaymentResult {
  const ref = `SIM-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  console.log('[MeSomb] SIMULATION MODE — returning mock success:', ref);
  return {
    success: true,
    transactionId: ref,
    reference: ref,
    status: 'SUCCESS',
    simulated: true,
    message: 'Payment simulated successfully (PAYMENT_SIMULATION=true)',
  };
}

/**
 * Collect (charge) a mobile money payment.
 * MeSomb pushes a USSD prompt to the user's handset.
 * Use mode = "synchronous" to wait for USSD confirmation before returning.
 *
 * IMPORTANT: Even a successful sync response is NOT the final status.
 * The MeSomb webhook is the authoritative source of truth.
 * Never credit wallets based on this response alone.
 */
export async function collectPayment(
  input: CollectPaymentInput
): Promise<MicroservicePaymentResult> {
  if (IS_SIMULATION) return simulatePaymentSuccess(input);

  // Native In-System Execution: execute directly on the server.
  try {
    const { collect } = await import('@/lib/mesomb-service');
    const res = await collect({
      phone: input.phone,
      amount: input.amount,
      service: input.service,
      type: input.type,
      userId: input.userId,
      trxID: input.trxID,
      mode: input.mode,
      customer: input.customer,
    });
    return {
      success: res.success,
      transactionId: res.transactionId ?? undefined,
      reference: res.reference ?? undefined,
      status: res.status ?? undefined,
      message: res.message ?? undefined,
      simulated: res.simulated,
      raw: res.raw,
    };
  } catch (err: any) {
    console.error('[MeSomb Native] collectPayment error:', err);
    return {
      success: false,
      error: 'PAYMENT_FAILED',
      message: err?.message || 'Payment collection failed',
    };
  }
}

/**
 * Deposit (payout) funds to a mobile money number.
 */
export async function depositPayment(
  input: DepositPaymentInput
): Promise<MicroservicePaymentResult> {
  if (IS_SIMULATION) return simulatePaymentSuccess(input);

  try {
    const { deposit } = await import('@/lib/mesomb-service');
    const res = await deposit({
      phone: input.phone,
      amount: input.amount,
      service: input.service,
      userId: input.userId,
    });
    return {
      success: res.success,
      transactionId: res.transactionId ?? undefined,
      reference: res.reference ?? undefined,
      status: res.status ?? undefined,
      message: res.message ?? undefined,
      simulated: res.simulated,
      raw: res.raw,
    };
  } catch (err: any) {
    console.error('[MeSomb Native] depositPayment error:', err);
    return {
      success: false,
      error: 'DEPOSIT_FAILED',
      message: err?.message || 'Deposit failed',
    };
  }
}

/**
 * Refund a previously collected transaction.
 *
 * No automatic refund route exists in the monolith — MeSomb handles reversals
 * out-of-band. Refunds are processed manually against the gateway.
 */
export async function refundTransaction(
  _input: RefundPaymentInput
): Promise<MicroservicePaymentResult> {
  if (IS_SIMULATION) return simulatePaymentSuccess(_input);
  return {
    success: false,
    error: 'REFUND_REQUIRES_GATEWAY',
    message: 'Refunds are processed manually against the gateway. No automatic refund route is configured.',
  };
}

/**
 * Fetch transaction statuses directly from MeSomb (in-system).
 */
export async function getTransactions(ids: string[]): Promise<MicroservicePaymentResult> {
  if (IS_SIMULATION) return simulatePaymentSuccess({ ids });

  try {
    const results = await Promise.all(
      ids.map((id) => import('@/lib/mesomb-service').then((m) => m.checkStatus(id)))
    );
    return { success: true, transactions: results };
  } catch (err: any) {
    console.error('[MeSomb Native] getTransactions error:', err?.message);
    return { success: false, error: 'TRANSACTIONS_FAILED', message: err?.message || 'Failed to fetch transactions' };
  }
}

/**
 * Check a specific transaction's current status (native in-system call).
 */
export async function checkTransaction(
  reference: string
): Promise<MicroservicePaymentResult> {
  if (IS_SIMULATION || (reference && reference.startsWith('SIM-'))) {
    return {
      success: true,
      transactionId: reference,
      reference,
      status: 'SUCCESS',
      simulated: true,
    };
  }

  try {
    const { checkStatus } = await import('@/lib/mesomb-service');
    const res = await checkStatus(reference);
    if (!res.success) {
      return { success: false, error: res.error || 'CHECK_FAILED', message: res.message || 'Status check failed' };
    }
    return {
      success: true,
      transactionId: res.transactionId || reference,
      reference: res.reference || reference,
      status: res.status || 'PENDING',
      raw: res.raw,
    };
  } catch (err: any) {
    console.error('[MeSomb Native] checkTransaction error:', err?.message);
    return { success: false, error: 'CHECK_FAILED', message: err?.message || 'Status check failed' };
  }
}

/**
 * Payment system health/status — reports the in-system MeSomb configuration.
 */
export async function getMicroserviceStatus(): Promise<MicroservicePaymentResult> {
  if (IS_SIMULATION) {
    return {
      success: true,
      status: 'simulated',
      message: 'Payment simulation mode active (PAYMENT_SIMULATION=true)',
      simulated: true,
    };
  }
  const { isMeSombConfigured } = await import('@/lib/mesomb-service');
  const configured = isMeSombConfigured();
  return {
    success: true,
    status: configured ? 'configured' : 'unconfigured',
    mode: 'native',
    configured,
    message: configured
      ? 'In-system MeSomb execution ready (no external microservice).'
      : 'MeSomb credentials missing — set MESOMB_APPLICATION_KEY, MESOMB_ACCESS_KEY, MESOMB_SECRET_KEY.',
  };
}
