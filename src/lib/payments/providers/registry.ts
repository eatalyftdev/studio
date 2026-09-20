/**
 * EataLyft Payments — Provider Registry
 *
 * Route handlers resolve a payment method to a concrete PaymentProvider here.
 * New providers (cards, bank transfer, USSD, remittances) are added by
 * registering their adapter — no route-handler rewiring required.
 */
import type { PaymentProvider } from '../types';
import { mesombProvider } from './mesomb';

const REGISTRY = new Map<string, PaymentProvider>();

export function registerProvider(provider: PaymentProvider): void {
  REGISTRY.set(provider.id, provider);
}

registerProvider(mesombProvider);

export function getProvider(id: string): PaymentProvider | undefined {
  return REGISTRY.get(id);
}

export function listProviders(): PaymentProvider[] {
  return Array.from(REGISTRY.values());
}

/** Resolve a provider for a raw gateway/operator string (e.g. "MTN"). */
export function resolveProviderForService(service: string): PaymentProvider | undefined {
  const s = (service || '').toUpperCase().trim();
  if (s === 'MTN' || s === 'ORANGE' || s === 'AIRTEL' || s === 'MESOMB') return mesombProvider;
  return undefined;
}