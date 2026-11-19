/**
 * mobile/shared/boxo-bridge.ts — Boxo Mini-App host bridge (Phase 7).
 *
 * Wraps the `@appboxo/expo-boxo-sdk` and `@appboxo/js-sdk` so the rest of the
 * app talks to a single typed surface. The bridge is responsible for:
 *   1. Initialising the SDK once (guard against double-init).
 *   2. Exposing a typed event bus for host ←→ miniapp messages.
 *   3. Routing `onPaymentRequest` callbacks to our native PaymentSheet.
 *   4. Sending the `Complete Order Payment` callback back to Boxo once our
 *      payment gateway has confirmed the charge (Boxo never captures money).
 *
 * The SDK is loaded lazily so a missing native module degrades to a no-op
 * rather than crashing the whole app.
 */

import { logger } from './logger';

// ── Event types ─────────────────────────────────────────────────────────────

export type BoxoHostEvent =
  | { type: 'ready'; payload: { appId: string } }
  | { type: 'close'; payload: { reason?: string } }
  | { type: 'payment_request'; payload: BoxoPaymentRequest }
  | { type: 'localization'; payload: { locale: string; currency: string } }
  | { type: 'session_token'; payload: { token: string; expiresIn: number } };

export interface BoxoPaymentRequest {
  orderId: string;
  amountMinor: number;
  currency: string;
  description?: string;
  items?: { name: string; quantity: number; priceMinor: number }[];
  callbackUrl?: string;
}

export interface BoxoPaymentResult {
  ok: boolean;
  providerRef?: string;
  error?: string;
}

export type BoxoPaymentHandler = (req: BoxoPaymentRequest) => Promise<BoxoPaymentResult>;

// ── Bridge state ────────────────────────────────────────────────────────────

let initialized = false;
let paymentHandler: BoxoPaymentHandler | null = null;
const listeners: Array<(event: BoxoHostEvent) => void> = [];

function emit(event: BoxoHostEvent) {
  for (const fn of listeners) {
    try { fn(event); } catch (e) {
      logger.error('boxo', 'listener threw', { error: (e as Error).message });
    }
  }
}

// ── Public API ──────────────────────────────────────────────────────────────

/** Register a callback that handles Boxo payment requests. */
export function onBoxoPaymentRequest(handler: BoxoPaymentHandler): void {
  paymentHandler = handler;
}

/** Subscribe to host events. Returns an unsubscribe function. */
export function onBoxoHostEvent(fn: (event: BoxoHostEvent) => void): () => void {
  listeners.push(fn);
  return () => {
    const idx = listeners.indexOf(fn);
    if (idx >= 0) listeners.splice(idx, 1);
  };
}

/** Initialise the Boxo SDK. Safe to call multiple times. */
export function initBoxoSDK(appId?: string): void {
  if (initialized) return;
  initialized = true;
  try {
    // Lazy require — the SDK may not be installed in every environment.
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    const boxo = require('@appboxo/expo-boxo-sdk');
    if (boxo?.init) {
      boxo.init({ appId });
    }
    logger.info('boxo', 'SDK initialised', { appId });
  } catch (e) {
    logger.warn('boxo', 'SDK init skipped (module unavailable)', { error: (e as Error).message });
  }
}

/** Send a message to the miniapp webview. No-op if the SDK is unavailable. */
export function sendToBoxo(action: string, payload?: Record<string, unknown>): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    const boxo = require('@appboxo/expo-boxo-sdk');
    if (boxo?.send) {
      boxo.send(action, payload);
    }
  } catch {
    // SDK not installed — silent no-op.
  }
}

/**
 * Handle an inbound Boxo payment request.
 * Returns the result to relay back to Boxo. The actual charging happens in
 * the PaymentSheet; this function just routes the request to the registered
 * handler and captures the outcome.
 */
export async function handleBoxoPaymentRequest(
  req: BoxoPaymentRequest,
): Promise<BoxoPaymentResult> {
  if (!paymentHandler) {
    return { ok: false, error: 'No payment handler registered' };
  }
  try {
    const result = await paymentHandler(req);
    return result;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Notify the host that we have completed the order payment (Boxo → host). */
export function completeOrderPayment(orderId: string, providerRef: string): void {
  sendToBoxo('AppBoxoCompleteOrderPayment', { orderId, providerRef });
}

/** Close the miniapp and return to the host shell. */
export function closeMiniapp(reason?: string): void {
  sendToBoxo('AppBoxoWebAppCloseMiniapp', { reason });
}

/** Dispatch a host event to all listeners (used by the webview bridge). */
export function dispatchHostEvent(event: BoxoHostEvent): void {
  emit(event);
}