/**
 * @fileOverview EataLyft — Native MeSomb Payment Service (In-System)
 * Replaces the standalone external MeSomb microservice.
 * Runs directly inside Next.js server runtime using `@hachther/mesomb`.
 *
 * SDK CONTRACT (v1.1.1):
 *   - makeCollect expects `payer`, makeDeposit expects `receiver` (NOT `phoneNumber`).
 *   - `trxID` is REQUIRED for webhook reconciliation — MeSomb mirrors it back as
 *     `reference` on every webhook event, which the main-app webhook handler
 *     (`/api/webhook/mesomb`) uses to find the `transactions/{trxID}` doc.
 *   - Response is a `TransactionResponse` (props only, NO getters):
 *       success: boolean | message: string | redirect: string
 *       transaction: Transaction | reference: string | status: 'SUCCESS'|'FAILED'|'PENDING'
 *     + methods isOperationSuccess() / isTransactionSuccess().
 */

import { PaymentOperation, RandomGenerator } from '@hachther/mesomb';
import type { TransactionResponse } from '@hachther/mesomb';
import type { PaymentService, PaymentType, CollectPaymentCustomer } from '@/lib/mesomb-client';

export interface NativeCollectInput {
  phone: string;
  amount: number;
  service: PaymentService;
  type: PaymentType | string;
  userId: string;
  trxID?: string;
  mode?: 'synchronous' | 'asynchronous';
  customer?: CollectPaymentCustomer;
  /** ISO 4217 code. Defaults to 'XAF' — the only MeSomb-supported currency today. */
  currency?: string;
  /** ISO 3166-1 alpha-2 country. Defaults to 'CM'. */
  country?: string;
}

export interface NativeDepositInput {
  phone: string;
  amount: number;
  service: PaymentService;
  userId: string;
  trxID?: string;
  /** ISO 4217 code. Defaults to 'XAF'. */
  currency?: string;
  /** ISO 3166-1 alpha-2 country. Defaults to 'CM'. */
  country?: string;
}

export interface NativePaymentResponse {
  success: boolean;
  transactionId?: string | null;
  reference?: string | null;
  status?: string;
  message?: string | null;
  simulated?: boolean;
  raw?: any;
  error?: string;
}

/**
 * Credentials are read at CALL time (not module load) so tests and runtime
 * config reloads see current values. Placeholders count as unset.
 */
function mesombConfig() {
  return {
    applicationKey: process.env.MESOMB_APPLICATION_KEY || '',
    accessKey:      process.env.MESOMB_ACCESS_KEY || '',
    secretKey:      process.env.MESOMB_SECRET_KEY || '',
  };
}

function hasCredential(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  const l = v.toLowerCase();
  return !['your-', 'replace-', 'example', 'xxx'].some((p) => l.startsWith(p));
}

export function isMeSombConfigured(): boolean {
  const c = mesombConfig();
  return Boolean(hasCredential(c.applicationKey) && hasCredential(c.accessKey) && hasCredential(c.secretKey));
}

/** Normalize a SDK TransactionResponse into our internal shape. */
function toNativeResponse(response: TransactionResponse, fallbackRef?: string): NativePaymentResponse {
  const tx = response.transaction as any;
  const ref = response.reference || fallbackRef || tx?.reference || null;
  // In async mode a dispatch returns status 'PENDING' — that is a SUCCESSFUL
  // dispatch (USSD pushed), NOT a failure. Only an explicit FAILED status (or
  // SDK exception) marks the dispatch as failed. Final money state comes from
  // the webhook, never from this sync response.
  const failed = response.status === 'FAILED';
  return {
    success: !failed,
    transactionId: tx?.fin_trx_id || tx?.pk || ref,
    reference: ref,
    status: response.status || 'PENDING',
    message: response.message || null,
    raw: response,
  };
}

/**
 * Initiates a customer charge (collection) via MeSomb.
 * If credentials are not set or PAYMENT_SIMULATION is true, gracefully simulates success.
 */
export async function collect(input: NativeCollectInput): Promise<NativePaymentResponse> {
  const { phone, amount, service, type, trxID, mode = 'synchronous', customer } = input;

  if (process.env.PAYMENT_SIMULATION === 'true' || !isMeSombConfigured()) {
    console.log(`[MeSomb Native] Simulating collection for ${phone}, amount=${amount} XAF, type=${type}`);
    const simulatedTrx = trxID || `SIM-${Date.now()}`;
    return {
      success: true,
      transactionId: `TX-SIM-${Date.now()}`,
      reference: simulatedTrx,
      status: 'SUCCESS',
      message: 'Payment collection simulated successfully',
      simulated: true,
    };
  }

  try {
    const cfg = mesombConfig();
    const payment = new PaymentOperation({
      applicationKey: cfg.applicationKey,
      accessKey:      cfg.accessKey,
      secretKey:      cfg.secretKey,
    });

    const nonce = RandomGenerator.nonce();

    const response = await payment.makeCollect({
      amount: Math.round(amount),
      service,
      payer: phone,                       // SDK expects `payer`, not `phoneNumber`
      nonce,
      trxID,                              // REQUIRED — webhook reconciliation key
      mode,                               // 'asynchronous' = USSD prompt flow
      country: input.country || 'CM',
      currency: input.currency || 'XAF',
      feesIncluded: true,                 // MeSomb computes its fees & includes in collect amount
      // Best-effort customer enrichment (SDK keys use FIRST_name / LAST_name).
      customer: customer && (customer.email || customer.firstName || customer.lastName)
        ? {
            phone,
            email:      customer.email,
            first_name: customer.firstName,
            last_name:  customer.lastName,
          }
        : undefined,
    });

    return toNativeResponse(response, trxID);
  } catch (err: any) {
    console.error('[MeSomb Native] Collection error:', err.message || err);
    return {
      success: false,
      error: 'COLLECT_FAILED',
      message: err?.message || 'Payment collection failed',
    };
  }
}

/**
 * Initiates a deposit (payout) to a mobile money handset.
 */
export async function deposit(input: NativeDepositInput): Promise<NativePaymentResponse> {
  const { phone, amount, service, userId, trxID } = input;

  if (process.env.PAYMENT_SIMULATION === 'true' || !isMeSombConfigured()) {
    console.log(`[MeSomb Native] Simulating deposit for ${phone}, amount=${amount} XAF to user ${userId}`);
    return {
      success: true,
      transactionId: `DEP-SIM-${Date.now()}`,
      reference: `DEP-REF-${Date.now()}`,
      status: 'SUCCESS',
      message: 'Deposit simulated successfully',
      simulated: true,
    };
  }

  try {
    const cfg = mesombConfig();
    const payment = new PaymentOperation({
      applicationKey: cfg.applicationKey,
      accessKey:      cfg.accessKey,
      secretKey:      cfg.secretKey,
    });

    const nonce = RandomGenerator.nonce();

    const response = await payment.makeDeposit({
      amount: Math.round(amount),
      service,
      receiver: phone,                    // SDK expects `receiver`, not `phoneNumber`
      nonce,
      trxID: trxID || `EATALYFT-DEP-${userId}-${Date.now()}`,
      country: input.country || 'CM',
      currency: input.currency || 'XAF',
    });

    return toNativeResponse(response);
  } catch (err: any) {
    console.error('[MeSomb Native] Deposit error:', err.message || err);
    return {
      success: false,
      error: 'DEPOSIT_FAILED',
      message: err?.message || 'Deposit failed',
    };
  }
}

/**
 * Check a previously initiated transaction's current status via the MeSomb
 * `payment/transactions/check` endpoint. Used to replace the retired
 * microservice status endpoint with a native in-system call.
 */
export async function checkStatus(reference: string): Promise<NativePaymentResponse> {
  if (process.env.PAYMENT_SIMULATION === 'true' || !isMeSombConfigured()) {
    return {
      success: true,
      reference,
      status: 'PENDING',
      message: 'Payment status simulated',
      simulated: true,
    };
  }

  try {
    const cfg = mesombConfig();
    const payment = new PaymentOperation({
      applicationKey: cfg.applicationKey,
      accessKey:      cfg.accessKey,
      secretKey:      cfg.secretKey,
    });

    const [tx] = await payment.checkTransactions([reference]);
    const raw = tx as any;
    const rawStatus = String(raw.status || raw.success || 'PENDING').toUpperCase();
    const failed = ['FAILED', 'FAIL', 'ERROR', 'CANCELLED', 'EXPIRED'].includes(rawStatus);

    return {
      success: true,                      // query succeeded (payment itself may still be failed)
      transactionId: raw.fin_trx_id || raw.pk || null,
      reference: raw.reference || reference,
      status: failed ? 'FAILED' : (rawStatus === 'SUCCESS' || rawStatus === 'SUCCESSFUL' || rawStatus === 'COMPLETED' ? 'SUCCESS' : 'PENDING'),
      message: raw.message || null,
      raw: tx,
    };
  } catch (err: any) {
    console.error('[MeSomb Native] checkStatus error:', err.message || err);
    return {
      success: false,
      error: 'CHECK_FAILED',
      message: err?.message || 'Status check failed',
    };
  }
}