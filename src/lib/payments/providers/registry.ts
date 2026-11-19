/**
 * EataLyft Payments — Provider Registry + Gateway Routing.
 *
 * Route handlers resolve a payment method to a concrete PaymentProvider here.
 * Routing policy (production):
 *
 *   1. Fapshi is the PRIMARY gateway. When `isFapshiConfigured()` is true,
 *      MTN · ORANGE route to it. CARD/WALLET are not supported (Fapshi has
 *      no card payments per its documentation).
 *   2. If Fapshi is NOT configured but Notch Pay IS (`isNotchConfigured()`),
 *      Notch Pay stays READ-ONLY for in-flight pre-cutover transactions
 *      (30-day drain period). No new charges route to Notch Pay.
 *   3. If neither gateway is configured → structured `INIT_FAILED` (HTTP 503):
 *      "No active payment gateway is available."
 *
 * MeSomb additionally stays registered for DRAIN reconciliation of in-flight
 * pre-cutover transactions.
 */
import type { PaymentProvider } from '../types';
import { mesombProvider } from './mesomb';
import { fapshiProvider } from './fapshi-provider';
import { notchpayProvider } from './notchpay';
import { isFapshiConfigured } from '@/lib/payments/providers/fapshi-provider';
import { isNotchConfigured } from '@/lib/notchpay-service';
import { isMeSombConfigured } from '@/lib/mesomb-service';

const REGISTRY = new Map<string, PaymentProvider>();

export function registerProvider(provider: PaymentProvider): void {
  REGISTRY.set(provider.id, provider);
}

registerProvider(fapshiProvider);
// Notch Pay stays registered for read-only drain of in-flight pre-cutover
// transactions (30-day cutover period). No new charges route to Notch Pay.
registerProvider(notchpayProvider);
// MeSomb stays registered for graceful fallback + drain reconciliation of
// in-flight pre-cutover transactions.
registerProvider(mesombProvider);

export function getProvider(id: string): PaymentProvider | undefined {
  return REGISTRY.get(id);
}

export function listProviders(): PaymentProvider[] {
  return Array.from(REGISTRY.values());
}

/** Channels the unified integration accepts. */
export type GatewayMethod = 'MTN' | 'ORANGE' | 'MOBILE' | 'MOMO';

/** Channels Fapshi can service (MTN / Orange mobile money only). */
const FAPSHI_CHANNELS = new Set(['MTN', 'ORANGE', 'MOBILE', 'MOMO', 'CM.MTN', 'CM.ORANGE', 'CM.MOBILE', 'FAPSHI']);

/** Channels MeSomb can service (mobile money only). */
const MESOMB_CHANNELS = new Set(['MTN', 'ORANGE']);

export function normalizeGatewayMethod(service: string | null | undefined): string {
  return (service || '').toUpperCase().trim();
}

/** Channels Notch Pay can service (drain path — read-only pre-cutover). */
const NOTCH_CHANNELS = new Set([
  'MTN', 'ORANGE', 'CARD', 'WALLET', 'MOBILE', 'MOMO',
  'CM.MTN', 'CM.ORANGE', 'CM.MOBILE', 'NOTCHPAY', 'NOTCH',
]);

/** True when the given method can be served by Notch Pay (drain). */
export function notchSupportsMethod(service: string | null | undefined): boolean {
  const s = normalizeGatewayMethod(service);
  return NOTCH_CHANNELS.has(s);
}

/** True when the given method can be served by Fapshi. */
export function fapshiSupportsMethod(service: string | null | undefined): boolean {
  const s = normalizeGatewayMethod(service);
  return FAPSHI_CHANNELS.has(s);
}

/** True when the given method can be served by MeSomb (drain/fallback). */
export function mesombSupportsMethod(service: string | null | undefined): boolean {
  const s = normalizeGatewayMethod(service);
  return MESOMB_CHANNELS.has(s) || s === 'AIRTEL' || s === 'MESOMB';
}

/** Structured error thrown when no gateway can service a charge. */
export class NoActiveGatewayError extends Error {
  readonly code = 'INIT_FAILED' as const;
  readonly status = 503 as const;
  constructor(message = 'No active payment gateway is available. Please try again shortly.') {
    super(message);
    this.name = 'NoActiveGatewayError';
  }
}

export interface GatewayRoutingResult {
  provider: PaymentProvider;
  /** Which gateway was selected (for manifest + audit fields). */
  gateway: 'fapshi' | 'notchpay' | 'mesomb';
  /** True when Fapshi is configured and was preferred. */
  fapshiActive: boolean;
  /** True when Notch Pay was used as read-only drain. */
  drain: boolean;
  /** True when MeSomb was used as the graceful fallback. */
  fallback: boolean;
}

/**
 * Resolve the active gateway for a payment method using the Fapshi primary →
 * Notch Pay drain policy. Returns `null` when the method is unknown, and
 * throws `NoActiveGatewayError` when the method is known but no gateway is
 * configured.
 */
export function resolveGatewayForMethod(service: string | null | undefined): GatewayRoutingResult | null {
  const s = normalizeGatewayMethod(service);
  const known = fapshiSupportsMethod(s) || notchSupportsMethod(s) || mesombSupportsMethod(s);
  if (!known) return null;

  // 1. Fapshi — primary gateway.
  if (isFapshiConfigured()) {
    if (fapshiSupportsMethod(s)) {
      return { provider: fapshiProvider, gateway: 'fapshi', fapshiActive: true, drain: false, fallback: false };
    }
    // Fapshi active but method not supported there (e.g. CARD/WALLET).
  }

  // 2. Notch Pay — read-only drain for in-flight transactions only.
  //    No new charges route to Notch Pay.
  if (isNotchConfigured() && notchSupportsMethod(s)) {
    return { provider: notchpayProvider, gateway: 'notchpay', fapshiActive: false, drain: true, fallback: false };
  }

  // 3. MeSomb — graceful fallback for the channels it supports.
  if (isMeSombConfigured() && mesombSupportsMethod(s) && MESOMB_CHANNELS.has(s)) {
    return { provider: mesombProvider, gateway: 'mesomb', fapshiActive: false, drain: false, fallback: true };
  }

  // 4. Neither gateway can service this charge.
  throw new NoActiveGatewayError();
}

/** True when at least one gateway is configured and live. */
export function hasActiveGateway(): boolean {
  try {
    return isFapshiConfigured() || isNotchConfigured() || isMeSombConfigured();
  } catch {
    return false;
  }
}

/** The preferred (primary) provider for new initiations. */
export function defaultProvider(): PaymentProvider {
  return fapshiProvider;
}
