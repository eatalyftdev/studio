/**
 * EataLyft Payments — Provider Registry + Gateway Routing.
 *
 * Route handlers resolve a payment method to a concrete PaymentProvider here.
 * Routing policy (production):
 *
 *   1. Notch Pay is the PRIMARY gateway. When `isNotchConfigured()` is true,
 *      MTN · ORANGE · CARD · WALLET all route to it.
 *   2. If Notch Pay is NOT configured but MeSomb IS (`isMeSombConfigured()`),
 *      we fall back gracefully to MeSomb for the mobile-money channels it
 *      supports (MTN/ORANGE). CARD/WALLET have no MeSomb equivalent and fail
 *      with a structured INIT_FAILED.
 *   3. If neither gateway is configured → structured `INIT_FAILED` (HTTP 503):
 *      "No active payment gateway is available."
 *
 * MeSomb additionally stays registered for DRAIN reconciliation of in-flight
 * pre-cutover transactions.
 */
import type { PaymentProvider } from '../types';
import { mesombProvider } from './mesomb';
import { notchpayProvider } from './notchpay';
import { isNotchConfigured } from '@/lib/notchpay-service';
import { isMeSombConfigured } from '@/lib/mesomb-service';

const REGISTRY = new Map<string, PaymentProvider>();

export function registerProvider(provider: PaymentProvider): void {
  REGISTRY.set(provider.id, provider);
}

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
export type GatewayMethod = 'MTN' | 'ORANGE' | 'CARD' | 'WALLET' | 'MOBILE' | 'MOMO';

/** Channels MeSomb can service (mobile money only). */
const MESOMB_CHANNELS = new Set(['MTN', 'ORANGE']);

export function normalizeGatewayMethod(service: string | null | undefined): string {
  return (service || '').toUpperCase().trim();
}

/** True when the given method can be served by Notch Pay. */
export function notchSupportsMethod(service: string | null | undefined): boolean {
  const s = normalizeGatewayMethod(service);
  return ['MTN', 'ORANGE', 'CARD', 'WALLET', 'MOBILE', 'MOMO', 'CM.MTN', 'CM.ORANGE', 'CM.MOBILE', 'NOTCHPAY', 'NOTCH'].includes(s);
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
  gateway: 'notchpay' | 'mesomb';
  /** True when Notch Pay is configured and was preferred. */
  notchActive: boolean;
  /** True when MeSomb was used as the graceful fallback. */
  fallback: boolean;
}

/**
 * Resolve the active gateway for a payment method using the Notch Pay →
 * MeSomb fallback policy. Returns `null` when the method is unknown, and
 * throws `NoActiveGatewayError` when the method is known but no gateway is
 * configured.
 */
export function resolveGatewayForMethod(service: string | null | undefined): GatewayRoutingResult | null {
  const s = normalizeGatewayMethod(service);
  const known = notchSupportsMethod(s) || mesombSupportsMethod(s);
  if (!known) return null;

  // 1. Notch Pay — primary gateway.
  if (isNotchConfigured()) {
    if (notchSupportsMethod(s)) {
      return { provider: notchpayProvider, gateway: 'notchpay', notchActive: true, fallback: false };
    }
    // Notch active but method not supported there (e.g. legacy AIRTEL).
  }

  // 2. MeSomb — graceful fallback for the channels it supports.
  if (isMeSombConfigured() && mesombSupportsMethod(s) && MESOMB_CHANNELS.has(s)) {
    return { provider: mesombProvider, gateway: 'mesomb', notchActive: false, fallback: true };
  }

  // 3. Neither gateway can service this charge.
  throw new NoActiveGatewayError();
}

/** True when at least one gateway is configured and live. */
export function hasActiveGateway(): boolean {
  try {
    return isNotchConfigured() || isMeSombConfigured();
  } catch {
    return false;
  }
}

/** The preferred (primary) provider for new initiations. */
export function defaultProvider(): PaymentProvider {
  return notchpayProvider;
}

/**
 * Legacy helper — resolve a provider for a raw gateway/operator string.
 * Preserved for callers that only need the adapter without fallback policy;
 * new code should prefer `resolveGatewayForMethod`.
 */
export function resolveProviderForService(service: string): PaymentProvider | undefined {
  const routing = (() => {
    try {
      return resolveGatewayForMethod(service);
    } catch {
      return null;
    }
  })();
  return routing?.provider;
}
