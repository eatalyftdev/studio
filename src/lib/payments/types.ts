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
  /** ISO-4217 currency (XAF). Optional — defaults to XAF at the provider. */
  currency?: string;
  customer?: { firstName?: string; lastName?: string; email?: string };
  /** Agency context threaded from the manifest (multi-service reference spec). */
  agencyId?: string | null;
  agencySlug?: string | null;
  /** Branch / station context threaded from the manifest. */
  branchId?: string | null;
  branchSlug?: string | null;
  /** Canonical service code used in the reference (RIDE · FOOD · … · WALLET). */
  serviceCode?: string | null;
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
  /** Hosted-checkout URL (Notch Pay cards/wallets). Client opens it; never trusts query params. */
  authorizationUrl?: string | null;
  /** Provider-native reference (Notch `trx.…`). Stored on transactions/{trxID}.notchReference. */
  notchReference?: string | null;
  /** Gross amount charged (gross-up incl. provider fee), minor units. */
  grossAmount?: number;
  /** Provider-native transaction id (Fapshi `transId`). */
  providerTransactionId?: string | null;
  /** True when this attempt fell back from a primary provider. */
  fallback?: boolean;
  /** Which provider this attempt fell back from. */
  fallbackFrom?: string | null;
  /** Machine-readable reason for the fallback. */
  fallbackReason?: string | null;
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

// ── Spec-aligned gateway layer (Phase 2) ─────────────────────────────────────
// The platform spec names the abstraction:
//   { name; isHealthy(); initiatePayment(); verifyPayment();
//     handleWebhook(); initiateTransfer(); verifyTransfer(); }
// It is implemented as an additive extension over the existing adapter seam
// (above) so current route handlers keep working while the new router and
// admin console use the spec surface. Adapters expose BOTH via asGateway().

/** Payout instruction for wallet withdrawals (MoMo/Orange Money). */
export interface TransferInstruction {
  /** Unique internal reference (withdrawal reference, never reused). */
  reference: string;
  /** Integer minor units (XAF). */
  amount: number;
  currency: string;
  /** E.164 destination handset. */
  destinationNumber: string;
  /** Provider channel, e.g. 'cm.mtn' | 'cm.orange' (Notch) or 'MTN' (MeSomb). */
  channel: string;
  /** Human label for the recipient (never PII beyond the name). */
  recipientName: string;
  description?: string;
}

export interface TransferResult {
  success: boolean;
  /** Provider-native reference (Notch transfer id / MeSomb transaction id). */
  providerRef?: string | null;
  reference: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  message?: string | null;
  error?: string;
  raw?: unknown;
}

export interface WebhookHandleResult {
  /** True when the event was accepted for processing (200 fast). */
  accepted: boolean;
  /** True when this event id was already seen (replay → no-op). */
  duplicate: boolean;
  /** Internal reference the event maps to, if resolvable synchronously. */
  reference?: string | null;
  reason?: string;
}

/**
 * Spec-surface gateway. Implemented by NotchPayProvider and MeSombProvider
 * (see providers/notchpay.ts + mesomb.ts via asGateway()).
 */
export interface GatewayProvider {
  /** Stable id: 'notchpay' | 'mesomb'. */
  name: string;
  /** Live probe (short timeout). False = health check failing → fallback. */
  isHealthy: () => Promise<boolean>;
  /** Charge the payer. Exactly ONE internal reference is created upstream. */
  initiatePayment: (
    input: PaymentProviderInitInput
  ) => Promise<PaymentProviderResult>;
  /** Re-verify a transaction with the provider API (source of truth). */
  verifyPayment: (reference: string) => Promise<PaymentProviderResult>;
  /**
   * Webhook entry: verify signature, dedupe the event id, return 200 fast.
   * Async-safe: heavy work (re-verify + credit) happens after accept.
   */
  handleWebhook: (
    rawBody: string,
    headers: Headers
  ) => Promise<WebhookHandleResult>;
  /** Payout to a handset (withdrawals). Unique reference per call. */
  initiateTransfer: (instruction: TransferInstruction) => Promise<TransferResult>;
  /** Re-verify a transfer with the provider API (withdrawal completion). */
  verifyTransfer: (providerRef: string) => Promise<TransferResult>;
}

/** DB-backed routing row (payment_providers table). */
export interface ProviderRouteConfig {
  name: string;
  enabled: boolean;
  priority: number;
  healthStatus: 'operational' | 'degraded' | 'outage' | 'unknown';
  lastCheckedAt: string | null;
  failureCount: number;
  circuitState: 'closed' | 'open' | 'half_open';
  circuitOpenedAt: string | null;
}

/** One row of the payment_attempts audit (last-100 admin view). */
export interface PaymentAttempt {
  id: string;
  internalReference: string;
  provider: string;
  providerReference: string | null;
  providerTransactionId: string | null;
  status: string;
  amountMinor: number;
  currency: string;
  feesMinor: number;
  fallbackFrom: string | null;
  fallbackReason: string | null;
  createdAt: string;
}