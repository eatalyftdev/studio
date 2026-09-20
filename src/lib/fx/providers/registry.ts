/**
 * EataLyft FX — Provider Registry
 *
 * Mirrors `src/lib/payments/providers/registry.ts`: route handlers and the
 * rate engine resolve a market-data source here. New providers (fixer,
 * ExchangeRate-API, …) are added by registering their adapter — no engine
 * rewiring required.
 */
import type { FxProvider } from '../types';
import { beacPegProvider } from './beac';
import { ecbProvider } from './ecb';

const REGISTRY = new Map<string, FxProvider>();

export function registerFxProvider(provider: FxProvider): void {
  REGISTRY.set(provider.id, provider);
}

registerFxProvider(ecbProvider);
registerFxProvider(beacPegProvider);

export function getFxProvider(id: string): FxProvider | undefined {
  return REGISTRY.get(id);
}

export function listFxProviders(): FxProvider[] {
  return Array.from(REGISTRY.values());
}

/** First ready provider in registration order (market first, peg last). */
export function firstReadyFxProvider(): FxProvider | undefined {
  return listFxProviders().find((p) => {
    try {
      return p.ready();
    } catch {
      return false;
    }
  });
}
