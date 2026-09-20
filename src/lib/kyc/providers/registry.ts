/**
 * EataLyft KYC — Provider registry (mirrors payments/providers/registry.ts).
 * Didit ships first; a second adapter registers here with zero engine changes.
 */
import type { KycProvider } from '../types';
import { diditProvider } from './didit';

const REGISTRY = new Map<string, KycProvider>();

export function registerKycProvider(provider: KycProvider): void {
  REGISTRY.set(provider.id, provider);
}

registerKycProvider(diditProvider);

export function getKycProvider(id: string): KycProvider | undefined {
  return REGISTRY.get(id);
}

export function defaultKycProvider(): KycProvider {
  return diditProvider;
}
