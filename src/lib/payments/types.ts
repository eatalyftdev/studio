/**
 * EataLyft Payments — Shared Types
 *
 * The provider adapter seam lets multiple payment methods (MTN/Orange mobile
 * money today; cards, bank transfers, international remittances later) plug
 * into the same route handlers without rewiring business logic.
 */
export interface PaymentProviderInitInput {
  /** Normalized E.164-ish phone for mobile money operators. */
  phone?: string;
  amount: number;
  /** Operator / channel, e.g. "MTN", "ORANGE", "CARD" */
  service: string;
  /** Internal service type (Ride, Food, Wallet, …) — for reconciliation. */
  type: string;
  userId: string;
  /** Prefixed reconciliation key (EATALYFT-*). Mirrored in webhook events. */
  reference?: string;
  mode?: 'synchronous' | 'asynchronous';
  customer?: { firstName?: string; lastName?: string; email?: string };
}

export interface PaymentProviderResult {
  success: boolean;
  /** Gateway/transaction id returned by the provider. */
  providerRef?: string | null;
  /** EataLyft reconciliation reference (usually == input.reference). */
  reference?: string | null;
  status?: 'PENDING' | 'SUCCESS' | 'FAILED';
  message?: string | null;
  simulated?: boolean;
  raw?: unknown;
  error?: string;
}

export interface PaymentProviderWebhookCheck {
  ok: boolean;
  reason: string;
  /** Transport timestamp claimed by the provider (unescaped). */
  timestamp?: number;
  /** Provider webhook event id, used for dedup. */
  eventId?: string | null;
}

export interface PaymentProvider {
  id: string;
  label: string;
  countries: string[];
  /** True when environment credentials are ready for live dispatch. */
  ready: () => boolean;
  /** Can this provider execute a given operation/channel? */
  supports: (input: Pick<PaymentProviderInitInput, 'service' | 'type'>) => boolean;
  /** Initiate a payment (collect/charge the payer). */
  initiate: (input: PaymentProviderInitInput) => Promise<PaymentProviderResult>;
  /** Optional payout (deposit) to a receiver — e.g. withdrawals/refunds. */
  deposit?: (input: PaymentProviderInitInput) => Promise<PaymentProviderResult>;
  /** Optional status check for in-flight transactions. */
  check?: (reference: string) => Promise<PaymentProviderResult>;
  /** Optional raw-body webhook signature verifier (fail-closed). */
  verifyWebhook?: (rawBody: string, headers: Headers) => PaymentProviderWebhookCheck;
}