/**
 * @fileOverview Boxo adapter — order payment orchestration.
 *
 * Direction map (https://boxo.mintlify.app/host-apps/BoxoPayments):
 *   Boxo → host : createOrderPayment, getOrderPaymentStatus
 *   host → Boxo : completeOrder (settlement callback)
 *
 * The service is free of Next.js/Firestore imports so it is unit-testable with
 * injected `BoxoOrderStore`, `BoxoSettlement`, and `BoxoCompleter`.
 *
 * MONEY RULE: when a trusted EataLyft order intent exists, the amount and
 * currency in a Boxo request are NEVER trusted — they are re-derived from the
 * intent. When no intent exists (Boxo calls Create Order Payment directly after
 * the user taps pay inside the miniapp), Boxo's amount/currency are validated
 * against a server-side allowlist (currency, integer XAF, bounds) instead of
 * being trusted blindly. The `hostapp_user_id` must resolve to a real
 * EataLyft user (injected `verifyUserId`).
 */
import { createHash } from 'node:crypto';
import { logger } from '@/lib/server-logger';
import { loadBoxoConfig } from './boxo.config';
import {
  calculateBoxoOrderPrice,
  DEFAULT_SERVICE_PRICING_POLICY,
  type BoxoServiceCategory,
  type ServicePricingPolicy,
} from '@/lib/pricing/service-pricing';
import { BoxoError } from './boxo.errors';
import type {
  BoxoCompleteOrderRequest,
  BoxoCompleteOrderResponse,
  BoxoHostCreateOrderPaymentResponse,
  BoxoHostPaymentStatusResponse,
  BoxoPaymentStatus,
} from './boxo.types';
import type {
  BoxoOrderIntentRecord,
  BoxoOrderPaymentRecord,
  BoxoOrderStore,
} from './boxo.order.store';
import type { BoxoSettlement } from './boxo.settlement';
import type {
  BoxoConfirmInput,
  BoxoHostCreateOrderPaymentInput,
  BoxoHostPaymentStatusInput,
  BoxoOrderIntentInput,
} from './boxo.schemas';

export interface BoxoCallerIdentity {
  clientId: string;
  userId?: string;
}

export interface BoxoCompleter {
  completeOrder(body: BoxoCompleteOrderRequest): Promise<BoxoCompleteOrderResponse>;
}

/** Currency allowlist for Boxo-originated amounts (no intent to re-derive from). */
export const BOXO_ALLOWED_CURRENCIES = new Set(['XAF']);

/** Minimum/maximum amount (minor units) for Boxo-originated orders. */
export const BOXO_MIN_AMOUNT_MINOR = 0;
export const BOXO_MAX_AMOUNT_MINOR = 10_000_000; // 100,000 XAF

export interface BoxoOrderServiceDeps {
  store: BoxoOrderStore;
  pricingPolicy?: ServicePricingPolicy;
  settlement: BoxoSettlement;
  boxo: BoxoCompleter;
  /**
   * Optional: verify that a `hostapp_user_id` is a real EataLyft user.
   * Provided by the route handler (Firestore-backed). When absent, user
   * existence is not checked.
   */
  verifyUserId?: (uid: string) => Promise<boolean>;
}

/** Validate a Boxo-supplied amount/currency when no trusted intent exists. */
export interface BoxoAmountValidation {
  ok: boolean;
  amount?: number;
  currency?: string;
  error_code?: string;
}

/**
 * Validate a Boxo-supplied decimal amount and currency when no trusted intent
 * exists to re-derive from. Returns the normalized amount/currency on success.
 */
export function validateBoxoAmount(
  amount: string | number | undefined,
  currency: string | undefined,
): BoxoAmountValidation {
  if (amount === undefined || amount === null || amount === '') {
    return { ok: false, error_code: 'INVALID_ORDER_DATA' };
  }
  const n = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    return { ok: false, error_code: 'INVALID_ORDER_DATA' };
  }
  if (n < BOXO_MIN_AMOUNT_MINOR || n > BOXO_MAX_AMOUNT_MINOR) {
    return { ok: false, error_code: 'AMOUNT_OUT_OF_RANGE' };
  }
  const c = currency?.toUpperCase();
  if (!c || !BOXO_ALLOWED_CURRENCIES.has(c)) {
    return { ok: false, error_code: 'CURRENCY_UNSUPPORTED' };
  }
  return { ok: true, amount: n, currency: c };
}

// ── Helpers ────────────────────────────────────────────────────────────────

const HASH_PREFIX = 'boxo_';

/** Deterministic, Firestore-safe document id. Never uses raw user input. */
export function boxoDocId(...parts: string[]): string {
  return HASH_PREFIX + createHash('sha256').update(parts.join('\u0000')).digest('hex').slice(0, 40);
}

export function intentDocId(miniappOrderId: string): string {
  return boxoDocId('intent', miniappOrderId);
}

export function paymentDocId(clientId: string, appId: string, miniappOrderId: string): string {
  return boxoDocId('payment', clientId, appId, miniappOrderId);
}

/** Parse a Boxo decimal into a 2-decimal number; throws on garbage. */
export function normalizeAmount(value: string | number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) {
    throw new BoxoError('Invalid order amount.', 'INVALID_ORDER_DATA', 200);
  }
  return Math.round(n * 100) / 100;
}

function intentRecord(input: BoxoOrderIntentInput, uid: string, now: string): BoxoOrderIntentRecord {
  return {
    id: intentDocId(input.miniappOrderId),
    uid,
    kind: input.kind,
    amount: normalizeAmount(input.amount),
    currency: input.currency.toUpperCase(),
    miniappOrderId: input.miniappOrderId,
    status: 'pending',
    metadata: input.metadata ?? {},
    createdAt: now,
    updatedAt: now,
  };
}

function assertConfiguredApp(appId: string): void {
  const cfg = loadBoxoConfig();
  if (!cfg) throw new BoxoError('Boxo is not configured.', 'BOXO_NOT_CONFIGURED', 503);
  const known = Object.values(cfg.miniappAppIds);
  // An empty map means the dashboard map is not set yet — do not hard-fail.
  if (known.length > 0 && !known.includes(appId)) {
    throw new BoxoError('Unknown miniapp app id.', 'INVALID_APP', 200);
  }
}

const BOXO_CATEGORIES = new Set<BoxoServiceCategory>([
  'esim', 'giftcards', 'games', 'billpay', 'hotels', 'other',
]);

function resolveBoxoCategory(kind: string | undefined, appId: string): BoxoServiceCategory {
  const normalized = (kind || '').toLowerCase().replace(/[-_\s]/g, '');
  if (BOXO_CATEGORIES.has(normalized as BoxoServiceCategory)) {
    return normalized as BoxoServiceCategory;
  }
  const cfg = loadBoxoConfig();
  for (const [category, configuredAppId] of Object.entries(cfg?.miniappAppIds ?? {})) {
    const key = category.toLowerCase().replace(/[-_\s]/g, '');
    if (configuredAppId === appId && BOXO_CATEGORIES.has(key as BoxoServiceCategory)) {
      return key as BoxoServiceCategory;
    }
  }
  return 'other';
}

// ── Miniapp → host intents ─────────────────────────────────────────────────

/** Create (or return) the trusted order intent for a miniapp checkout. */
export async function createOrderIntent(
  store: BoxoOrderStore,
  input: BoxoOrderIntentInput,
  uid: string,
): Promise<BoxoOrderIntentRecord> {
  const id = intentDocId(input.miniappOrderId);
  const existing = await store.getIntent(id);
  if (existing) {
    if (existing.uid !== uid) throw new BoxoError('Order already exists.', 'ORDER_ALREADY_EXISTS', 409);
    return existing;
  }
  const record = intentRecord(input, uid, new Date().toISOString());
  await store.createIntent(record);
  return record;
}

// ── Boxo → host: create order payment ──────────────────────────────────────

export interface CreateOrderPaymentResult {
  httpStatus: number;
  body: BoxoHostCreateOrderPaymentResponse;
}

export async function createOrderPayment(
  deps: Pick<BoxoOrderServiceDeps, 'store' | 'verifyUserId' | 'pricingPolicy'>,
  input: BoxoHostCreateOrderPaymentInput,
  caller: BoxoCallerIdentity,
): Promise<CreateOrderPaymentResult> {
  assertConfiguredApp(input.app_id);

  const miniappOrderId = input.order.miniapp_order_id;
  if (!miniappOrderId || typeof miniappOrderId !== 'string' || !miniappOrderId.trim()) {
    return { httpStatus: 200, body: { error_code: 'INVALID_ORDER_DATA' } };
  }
  const requestedUserId = input.order.hostapp_user_id;
  const userId = requestedUserId || caller.userId;

  // Validate hostapp_user_id is present and is a real EataLyft user.
  if (!userId) {
    return { httpStatus: 200, body: { error_code: 'INVALID_ORDER_DATA' } };
  }
  if (deps.verifyUserId) {
    const userOk = await deps.verifyUserId(userId);
    if (!userOk) {
      return { httpStatus: 200, body: { error_code: 'USER_NOT_FOUND' } };
    }
  }

  // Look up a trusted intent, if one exists for this miniapp order.
  let intent: BoxoOrderIntentRecord | null = null;
  if (miniappOrderId) {
    intent = await deps.store.getIntent(intentDocId(miniappOrderId));
  }

  let amount: number;
  let currency: string;
  let category: BoxoServiceCategory = 'other';

  if (intent) {
    // Re-derive amount/currency from the trusted intent — Boxo cannot change them.
    if (intent.status !== 'pending') {
      return { httpStatus: 200, body: { error_code: 'ORDER_NOT_FOUND' } };
    }
    try {
      amount = normalizeAmount(input.order.amount);
    } catch {
      return { httpStatus: 200, body: { error_code: 'INVALID_ORDER_DATA' } };
    }
    currency = input.order.currency.toUpperCase();
    if (amount !== intent.amount || currency !== intent.currency) {
      logger.warn('[boxo] order payment amount mismatch', {
        extra: { miniappOrderId, requestedAmount: amount, intentAmount: intent.amount },
      });
      return { httpStatus: 200, body: { error_code: 'AMOUNT_MISMATCH' } };
    }
    if (userId && userId !== intent.uid) {
      return { httpStatus: 200, body: { error_code: 'USER_MISMATCH' } };
    }
    category = resolveBoxoCategory(intent.kind, input.app_id);
  } else {
    // No trusted intent — Boxo calls Create Order Payment directly after the
    // user taps pay inside the miniapp. Validate Boxo's amount server-side.
    const validation = validateBoxoAmount(input.order.amount, input.order.currency);
    if (!validation.ok) {
      return { httpStatus: 200, body: { error_code: validation.error_code } };
    }
    amount = validation.amount!;
    currency = validation.currency!;
    category = resolveBoxoCategory(undefined, input.app_id);
  }

  const pricingSnapshot = calculateBoxoOrderPrice(
    category,
    amount,
    deps.pricingPolicy ?? DEFAULT_SERVICE_PRICING_POLICY,
  );

  // Boxo may call Create Order Payment directly without a previously-created
  // intent. Create a trusted host-side intent now so settlement still has an
  // immutable user, amount, currency and service kind. Re-check after create
  // to close the race with a concurrently-created intent.
  if (!intent) {
    intent = await createOrderIntent(deps.store, {
      kind: category,
      amount,
      currency,
      miniappOrderId,
      metadata: input.order.custom_attributes ?? {},
    }, userId);
    if (intent.uid !== userId) {
      return { httpStatus: 200, body: { error_code: 'USER_MISMATCH' } };
    }
    if (intent.amount !== amount || intent.currency !== currency) {
      return { httpStatus: 200, body: { error_code: 'AMOUNT_MISMATCH' } };
    }
  }
  const wholesaleRaw = input.order.wholesale_total;
  const boxoWholesaleAmount = wholesaleRaw === undefined
    ? null
    : normalizeAmount(wholesaleRaw);
  const now = new Date().toISOString();
  const customAttributes = {
    ...(intent?.metadata ?? {}),
    ...(input.order.custom_attributes ?? {}),
    eatalyft_pricing: {
      original_boxo_amount: amount,
      customer_total: pricingSnapshot.customerTotal,
      service_markup_amount: pricingSnapshot.serviceMarkupAmount,
      service_markup_percent: pricingSnapshot.serviceMarkupPercent,
      platform_fee_amount: pricingSnapshot.platformFeeAmount,
      platform_fee_percent: pricingSnapshot.platformFeePercent,
      total_fee_amount: pricingSnapshot.totalFeeAmount,
      total_fee_percent: pricingSnapshot.totalFeePercent,
      currency,
      pricing_version: pricingSnapshot.pricingVersion,
    },
  };
  const record: BoxoOrderPaymentRecord = {
    id: paymentDocId(caller.clientId, input.app_id, miniappOrderId ?? ''),
    intentId: intent?.id ?? '',
    appId: input.app_id,
    clientId: caller.clientId,
    hostappUserId: userId,
    miniappOrderId: miniappOrderId ?? null,
    amount,
    customerAmount: pricingSnapshot.customerTotal,
    pricingSnapshot,
    boxoWholesaleAmount,
    originalOrder: input.order,
    currency,
    status: 'in_process',
    failReason: null,
    customAttributes,
    createdAt: now,
    updatedAt: now,
  };
  const stored = await deps.store.createOrderPayment(record);
  return { httpStatus: 200, body: { order_payment_id: stored.id, custom_attributes: stored.customAttributes } };
}

// ── Boxo → host: get order payment status ──────────────────────────────────

export async function getOrderPaymentStatus(
  store: BoxoOrderStore,
  input: BoxoHostPaymentStatusInput,
): Promise<BoxoHostPaymentStatusResponse> {
  const record = await store.getOrderPayment(input.order_payment_id);
  if (!record || record.appId !== input.app_id || record.clientId !== input.client_id) {
    return { error_code: 'ORDER_NOT_FOUND' };
  }
  return {
    app_id: record.appId,
    client_id: record.clientId,
    order_payment_id: record.id,
    payment_status: record.status,
    payment_fail_reason: record.failReason,
    custom_attributes: record.customAttributes,
  };
}

// ── Host user → host: confirm/settle ───────────────────────────────────────

export interface ConfirmOrderPaymentResult {
  status: BoxoPaymentStatus;
  failReason?: string | null;
}

export async function confirmOrderPayment(
  deps: BoxoOrderServiceDeps,
  orderPaymentId: string,
  uid: string,
  input: BoxoConfirmInput,
): Promise<ConfirmOrderPaymentResult> {
  const payment = await deps.store.getOrderPayment(orderPaymentId);
  if (!payment) throw new BoxoError('Order payment not found.', 'ORDER_NOT_FOUND', 404);
  if (payment.hostappUserId !== uid) throw new BoxoError('Forbidden.', 'FORBIDDEN', 403);

  if (payment.status !== 'in_process') {
    return { status: payment.status, failReason: payment.failReason };
  }

  let result: { status: BoxoPaymentStatus; failReason?: string } = {
    status: input.status,
    failReason: input.failReason,
  };

  if (input.status === 'paid') {
    const intent = await deps.store.getIntent(payment.intentId);
    if (!intent) throw new BoxoError('Order intent not found.', 'ORDER_NOT_FOUND', 404);
    const settled = await deps.settlement.settle(payment, intent);
    result = { status: settled.status, failReason: settled.failReason };
    if (settled.status === 'paid') {
      await deps.store.markIntentConsumed(intent.id);
    }
  }

  await deps.store.updateOrderPayment(orderPaymentId, {
    status: result.status,
    failReason: result.failReason ?? null,
  });

  // Best-effort callback so Boxo relays the status to the miniapp backend.
  try {
    await deps.boxo.completeOrder({
      app_id: payment.appId,
      client_id: payment.clientId,
      order_payment_id: payment.id,
      payment_status: result.status,
      payment_fail_reason: result.failReason ?? null,
      custom_attributes: payment.customAttributes,
    });
  } catch (err) {
    logger.warn('[boxo] complete-order callback failed', {
      extra: { orderPaymentId, error: err instanceof Error ? err.message : String(err) },
    });
  }

  return { status: result.status, failReason: result.failReason ?? null };
}
// ── Order payment state transitions (called from webhook) ─────────────────────

/** Mark an order payment as paid. */
export async function markPaid(store: BoxoOrderStore, orderPaymentId: string): Promise<void> {
  const payment = await store.getOrderPayment(orderPaymentId);
  if (!payment) throw new BoxoError('Order payment not found.', 'ORDER_NOT_FOUND', 404);
  await store.updateOrderPayment(orderPaymentId, { status: 'paid', failReason: null });
}

/** Mark an order payment as failed. */
export async function markFailed(
  store: BoxoOrderStore,
  orderPaymentId: string,
  failReason: string,
): Promise<void> {
  const payment = await store.getOrderPayment(orderPaymentId);
  if (!payment) throw new BoxoError('Order payment not found.', 'ORDER_NOT_FOUND', 404);
  await store.updateOrderPayment(orderPaymentId, { status: 'failed', failReason });
}

/** Mark an order payment as expired. */
export async function markExpired(store: BoxoOrderStore, orderPaymentId: string): Promise<void> {
  const payment = await store.getOrderPayment(orderPaymentId);
  if (!payment) throw new BoxoError('Order payment not found.', 'ORDER_NOT_FOUND', 404);
  await store.updateOrderPayment(orderPaymentId, { status: 'expired', failReason: null });
}

// ── Host user → host: confirm/settle ───────────────────────────────────────
