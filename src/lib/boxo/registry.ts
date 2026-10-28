/**
 * @fileOverview Boxo adapter — miniapp registry.
 *
 * The registry maps service categories to Boxo Showroom app ids. It is
 * populated by the product owner from docs/boxo/SHOWROOM-SELECTION.md and
 * read by the host app (server registry + mobile allowlist). Never invent app
 * ids: an empty registry rejects every app id, so no miniapp is reachable
 * until the owner fills it in.
 */
import { loadBoxoConfig } from './boxo.config';

const raw = loadBoxoConfig()?.miniappAppIds ?? {};

export const boxoAppIds = new Set(Object.values(raw));

export function isAllowedAppId(appId: string): boolean {
  return boxoAppIds.size > 0 && boxoAppIds.has(appId);
}

export function registryCategories(): Record<string, string> {
  return { ...raw };
}
