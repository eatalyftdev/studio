/**
 * @fileOverview EataLyft Payment Microservice Client
 * Central wrapper for all payment operations via https://eatapay.eatalyft.cm
 *
 * Set PAYMENT_SIMULATION=true in environment variables to simulate payments
 * without a live MeSomb connection (useful for development and testing).
 *
 * DO NOT call the MeSomb SDK directly from the EataLyft main app.
 * All payment operations must go through this client.
 *
 * IMPORTANT: The microservice result tells us the payment was DISPATCHED,
 * not confirmed. Final status ALWAYS comes from the MeSomb webhook.
 * Do NOT credit wallets or update mission status based on this response.
 */

const MICROSERVICE_URL =
  process.env.MESOMB_MICROSERVICE_URL ||
  'https://eatapay.eatalyft.cm';

const MESOMB_SERVICE_KEY = process.env.MESOMB_SERVICE_KEY || '';
const EATAPAY_INTERNAL_KEY = process.env.EATAPAY_INTERNAL_KEY || '';
const EATAPAY_USER_AGENT = 'EataLyft-MainApp/1.0';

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
 * Maps a raw MeSomb/microservice status string to our internal enum.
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

function isHtmlChallenge(text: string): boolean {
  const normalized = text.toLowerCase();
  return normalized.includes('<!doctype html')
    || normalized.includes('<html')
    || normalized.includes('just a moment...')
    || normalized.includes('cf-chl-')
    || normalized.includes('cloudflare');
}

function isGatewayBlock(result: MicroservicePaymentResult): boolean {
  return result.error === 'GATEWAY_BLOCKED';
}

function logGatewayBlock(path: string, status: number, contentType: string, retried: boolean): void {
  console.error('[EataPay] Gateway block detected:', {
    timestamp: new Date().toISOString(),
    route: path,
    status,
    responseType: contentType.includes('html') ? 'html-challenge' : 'non-json-or-json-error',
    retried,
  });
}

async function callMicroserviceOnce(
  path: string,
  method: 'GET' | 'POST',
  body: object | undefined,
  timeoutMs: number,
): Promise<MicroservicePaymentResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    console.log('[EataPay] Sending to MeSomb:', {
      url: `${MICROSERVICE_URL}${path}`,
      method,
      hasPayload: !!body,
    });

    const res = await fetch(`${MICROSERVICE_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-service-key': MESOMB_SERVICE_KEY,
        'X-Internal-Service-Key': EATAPAY_INTERNAL_KEY,
        'User-Agent': EATAPAY_USER_AGENT,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    const contentType = res.headers.get('content-type') || '';
    clearTimeout(timer);

    if (res.status === 403 && isHtmlChallenge(text)) {
      return { success: false, error: 'GATEWAY_BLOCKED' };
    }

    let data: any;
    if (contentType.includes('application/json')) {
      try {
        data = JSON.parse(text);
      } catch (jsonErr) {
        console.error('[MeSomb Client] JSON Parse Error:', jsonErr);
        return { success: false, error: 'MALFORMED_RESPONSE' };
      }
    } else {
      console.warn(`[MeSomb Client] Non-JSON response (${res.status})`);
      return { success: false, error: `HTTP_${res.status}` };
    }

    if (!res.ok && data.success === undefined) data.success = false;
    return data as MicroservicePaymentResult;
  } catch (err: any) {
    clearTimeout(timer);
    const isAbort = err?.name === 'AbortError';
    const errorCode = isAbort ? 'TIMEOUT' : 'NETWORK_ERROR';
    console.error(`[MeSomb Client] ${path} failed:`, isAbort ? 'Timed out' : err?.message);
    return { success: false, error: errorCode };
  }
}

async function callMicroservice(
  path: string,
  method: 'GET' | 'POST',
  body?: object,
  timeoutMs = 120_000,
): Promise<MicroservicePaymentResult> {
  if (!IS_SIMULATION && !EATAPAY_INTERNAL_KEY) {
    console.error('[EataPay] EATAPAY_INTERNAL_KEY is not configured; refusing live dispatch.', {
      route: path,
      timestamp: new Date().toISOString(),
    });
    return { success: false, error: 'CONFIGURATION_ERROR' };
  }

  let result = await callMicroserviceOnce(path, method, body, timeoutMs);
  if (!isGatewayBlock(result)) return result;

  logGatewayBlock(path, 403, 'text/html', false);
  await new Promise((resolve) => setTimeout(resolve, 750));
  result = await callMicroserviceOnce(path, method, body, timeoutMs);
  if (isGatewayBlock(result)) logGatewayBlock(path, 403, 'text/html', true);
  return result;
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

  const body: Record<string, any> = {
    phone:   input.phone,
    amount:  input.amount,
    service: input.service,
    type:    input.type,
    userId:  input.userId,
    mode:    input.mode || 'asynchronous',
  };
  if (input.trxID)    body.trxID    = input.trxID;
  if (input.customer) body.customer = input.customer;
  return callMicroservice('/api/payments/collect', 'POST', body);
}

/**
 * Deposit (payout) funds to a mobile money number.
 */
export async function depositPayment(
  input: DepositPaymentInput
): Promise<MicroservicePaymentResult> {
  if (IS_SIMULATION) return simulatePaymentSuccess(input);
  return callMicroservice('/api/payments/deposit', 'POST', input);
}

/**
 * Refund a previously collected transaction.
 */
export async function refundTransaction(
  input: RefundPaymentInput
): Promise<MicroservicePaymentResult> {
  if (IS_SIMULATION) return simulatePaymentSuccess(input);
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
  if (IS_SIMULATION || (reference && reference.startsWith('SIM-'))) {
    return {
      success: true,
      transactionId: reference,
      reference,
      status: 'SUCCESS',
      simulated: true,
    };
  }
  return callMicroservice(
    `/api/payments/transactions/check?reference=${encodeURIComponent(reference)}&source=EXTERNAL`,
    'GET'
  );
}

/**
 * Get the microservice system health/status.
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
  return callMicroservice('/api/payments/status', 'GET', undefined, 5_000);
}
