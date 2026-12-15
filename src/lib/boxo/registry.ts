/**
 * @fileOverview Boxo adapter — miniapp registry.
 *
 * The registry maps service categories to Boxo Showroom app ids. It is
 * populated by the product owner from docs/boxo/SHOWROOM-SELECTION.md and
 * read by the host app (server registry + mobile allowlist). Never invent app
 * ids: an empty registry rejects every app id, so no miniapp is reachable
 * until the owner fills it in.
 *
 * Sources (merged, Firestore wins per category):
 *   1. Env: `BOXO_MINIAPP_APP_IDS` JSON map and/or per-category
 *      `BOXO_APP_ID_ESIM|GIFTCARDS|GAMES|BILLPAY|HOTELS`.
 *   2. Firestore `boxo_services/{appId}` docs:
 *      { category, label?, active, sandbox, markupPercent (default 2) }.
 *
 * Single-ID fallback: categories without an explicit id in either source
 * resolve to the shared `BOXO_MINIAPP_ID` (see boxo.config) and are flagged
 * `fallback: true`; the launch metadata still carries `{ category }` so the
 * miniapp knows which surface opened it.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import { loadBoxoConfig, sharedBoxoMiniappId } from './boxo.config';

const raw = loadBoxoConfig()?.miniappAppIds ?? {};

export const boxoAppIds = new Set(Object.values(raw));

export function isAllowedAppId(appId: string): boolean {
  return boxoAppIds.size > 0 && boxoAppIds.has(appId);
}

export function registryCategories(): Record<string, string> {
  return { ...raw };
}

export const DEFAULT_BOXO_MARKUP_PERCENT = 2;

export interface BoxoRegistryEntry {
  category: string;
  appId: string;
  label?: string;
  active: boolean;
  sandbox: boolean;
  markupPercent: number;
  /** True when this category resolved through the single shared miniapp id. */
  fallback: boolean;
  /** Launch metadata handed to the miniapp (`{ category }`). */
  metadata: { category: string };
}

/** Env registry merged with Firestore `boxo_services` overrides. */
export async function getBoxoRegistry(): Promise<BoxoRegistryEntry[]> {
  const byCategory = new Map<string, BoxoRegistryEntry>();
  for (const [category, appId] of Object.entries(raw)) {
    if (appId) {
      byCategory.set(category, {
        category,
        appId,
        active: true,
        sandbox: false,
        markupPercent: DEFAULT_BOXO_MARKUP_PERCENT,
        fallback: false,
        metadata: { category },
      });
    }
  }

  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('boxo_services').get();
      for (const doc of snap.docs) {
        const d = (doc.data() ?? {}) as Record<string, unknown>;
        const appId = typeof d.appId === 'string' && d.appId ? d.appId : doc.id;
        let category =
          typeof d.category === 'string' && d.category
            ? d.category
            : [...byCategory.entries()].find(([, e]) => e.appId === appId)?.[0];
        if (!category) continue;
        byCategory.set(category, {
          category,
          appId,
          label: typeof d.label === 'string' ? d.label : undefined,
          active: d.active !== false,
          sandbox: d.sandbox === true,
          markupPercent:
            typeof d.markupPercent === 'number' && Number.isFinite(d.markupPercent)
              ? d.markupPercent
              : DEFAULT_BOXO_MARKUP_PERCENT,
          fallback: false,
          metadata: { category },
        });
      }
    }
  } catch {
    // Firestore unavailable — env registry remains authoritative.
  }

  // Single-ID fallback flag: the shared id serving multiple categories.
  const sharedId = sharedBoxoMiniappId();
  if (sharedId) {
    const usage = new Map<string, number>();
    for (const entry of byCategory.values()) {
      usage.set(entry.appId, (usage.get(entry.appId) ?? 0) + 1);
    }
    for (const entry of byCategory.values()) {
      if (entry.appId === sharedId && (usage.get(entry.appId) ?? 0) > 1) {
        entry.fallback = true;
      }
    }
  }

  return [...byCategory.values()];
}

/** Resolves one category to its registry entry (explicit id or shared fallback). */
export async function getBoxoAppForCategory(category: string): Promise<BoxoRegistryEntry | null> {
  const key = category.trim().toLowerCase();
  if (!key) return null;
  const entries = await getBoxoRegistry();
  return entries.find((e) => e.category.toLowerCase() === key && e.active && e.appId) ?? null;
}
