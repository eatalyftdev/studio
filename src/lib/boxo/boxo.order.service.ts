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
 * MONEY RULE: the amount and currency in a Boxo request are NEVER trusted. They
 * are re-derived from the EataLyft order intent created by the miniapp before
 * checkout. A missing/mismatched intent is rejected, so a compromised platform
 * cannot make the host debit an arbitrary amount.
 */
import { createHash } from 'node:crypto';
import { logger } from '@/lib/server-logger';
import { loadBoxoConfig } from './boxo.config';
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

export interface BoxoOrderServiceDeps {
  store: BoxoOrderStore;
  settlement: BoxoSettlement;
  boxo: BoxoCompleter;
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
  deps: Pick<BoxoOrderServiceDeps, 'store'>,
  input: BoxoHostCreateOrderPaymentInput,
  caller: BoxoCallerIdentity,
): Promise<CreateOrderPaymentResult> {
  assertConfiguredApp(input.app_id);

  const miniappOrderId = input.order.miniapp_order_id;
  if (!miniappOrderId) {
    return { httpStatus: 200, body: { error_code: 'INVALID_ORDER_DATA' } };
  }

  const intent = await deps.store.getIntent(intentDocId(miniappOrderId));
  if (!intent || intent.status !== 'pending') {
    return { httpStatus: 200, body: { error_code: 'ORDER_NOT_FOUND' } };
  }

  const requestedUserId = input.order.hostapp_user_id;
  if (caller.userId && requestedUserId && caller.userId !== requestedUserId) {
    return { httpStatus: 200, body: { error_code: 'USER_MISMATCH' } };
  }
  const userId = requestedUserId || caller.userId;
  if (!userId || userId !== intent.uid) {
    return { httpStatus: 200, body: { error_code: 'USER_MISMATCH' } };
  }

  let amount: number;
  try {
    amount = normalizeAmount(input.order.amount);
  } catch {
    return { httpStatus: 200, body: { error_code: 'INVALID_ORDER_DATA' } };
  }
  const currency = input.order.currency.toUpperCase();
  if (amount !== intent.amount || currency !== intent.currency) {
    // The platform is not allowed to change the price the miniapp committed to.
    logger.warn('[boxo] order payment amount mismatch', {
      extra: { miniappOrderId, requestedAmount: amount, intentAmount: intent.amount },
    });
    return { httpStatus: 200, body: { error_code: 'AMOUNT_MISMATCH' } };
  }

  const now = new Date().toISOString();
  const record: BoxoOrderPaymentRecord = {
    id: paymentDocId(caller.clientId, input.app_id, miniappOrderId),
    intentId: intent.id,
    appId: input.app_id,
    clientId: caller.clientId,
    hostappUserId: intent.uid,
    miniappOrderId,
    amount: intent.amount,
    currency: intent.currency,
    status: 'in_process',
    failReason: null,
    customAttributes: { ...intent.metadata, ...(input.order.custom_attributes ?? {}) },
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
