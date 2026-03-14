/**
 * @fileOverview EataLyft Payment Microservice Client
 * Central wrapper for all payment operations via https://mesomb.eatalyft.cm
 *
 * DO NOT call the MeSomb SDK directly from the EataLyft main app.
 * All payment operations must go through this client.
 */

const MICROSERVICE_URL =
  process.env.MESOMB_MICROSERVICE_URL || 'https://mesomb.eatalyft.cm';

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

export interface CollectPaymentInput {
  phone: string;
  amount: number;
  service: PaymentService;
  type: PaymentType | string;
  userId: string;
  mode?: 'synchronous' | 'asynchronous';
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

export interface MicroservicePaymentResult {
  success: boolean;
  transactionId?: string;
  reference?: string;
  status?: string;
  error?: string;
  message?: string;
  [key: string]: any;
}

async function callMicroservice(
  path: string,
  method: 'GET' | 'POST',
  body?: object,
  timeoutMs = 120_000
): Promise<MicroservicePaymentResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${MICROSERVICE_URL}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    clearTimeout(timer);

    let data: any;
    try {
      data = await res.json();
    } catch {
      data = { success: false, error: `HTTP ${res.status} — no JSON body` };
    }

    if (!res.ok && data.success === undefined) {
      data.success = false;
    }

    return data as MicroservicePaymentResult;
  } catch (err: any) {
    clearTimeout(timer);
    const message =
      err?.name === 'AbortError'
        ? 'Payment microservice timed out (>120s)'
        : err?.message || 'Microservice unreachable';
    console.error(`[MeSomb Client] ${path} failed: ${message}`);
    return { success: false, error: message };
  }
}

/**
 * Collect (charge) a mobile money payment.
 * MeSomb pushes a USSD prompt to the user's handset.
 * Use mode = "synchronous" to wait for confirmation before returning.
 */
export async function collectPayment(
  input: CollectPaymentInput
): Promise<MicroservicePaymentResult> {
  return callMicroservice('/api/payments/collect', 'POST', {
    phone: input.phone,
    amount: input.amount,
    service: input.service,
    type: input.type,
    userId: input.userId,
    mode: input.mode || 'synchronous',
  });
}

/**
 * Deposit (payout) funds to a mobile money number.
 */
export async function depositPayment(
  input: DepositPaymentInput
): Promise<MicroservicePaymentResult> {
  return callMicroservice('/api/payments/deposit', 'POST', input);
}

/**
 * Refund a previously collected transaction.
 */
export async function refundTransaction(
  input: RefundPaymentInput
): Promise<MicroservicePaymentResult> {
  return callMicroservice('/api/payments/refund', 'POST', input);
}

/**
 * Fetch all transactions logged by the microservice.
 */
export async function getTransactions(): Promise<MicroservicePaymentResult> {
  return callMicroservice('/api/payments/transactions', 'GET');
}

/**
 * Check a specific transaction's current status.
 */
export async function checkTransaction(
  reference: string
): Promise<MicroservicePaymentResult> {
  return callMicroservice(
    `/api/payments/transactions/check?reference=${encodeURIComponent(reference)}`,
    'GET'
  );
}

/**
 * Get the microservice system health/status.
 */
export async function getMicroserviceStatus(): Promise<MicroservicePaymentResult> {
  return callMicroservice('/api/payments/status', 'GET', undefined, 5_000);
}
