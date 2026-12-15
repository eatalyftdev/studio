/**
 * @fileOverview Boxo adapter — host-app (EataLyft) configuration.
 *
 * Server-only. Never imported by client bundles. Reads Boxo host-app credentials
 * from the environment and answers `isBoxoConfigured()`. When Boxo is not
 * configured (the default — no credentials exist yet), every Boxo feature
 * degrades to an explicit 503 "unconfigured" rather than inventing responses
 * (spec §8 / RULE 8: do not invent APIs).
 *
 * Env vars (server scope only — never `NEXT_PUBLIC_*`):
 *   BOXO_PLATFORM_URL           Base URL of the Boxo platform (e.g. https://api.boxo.io or sandbox).
 *   BOXO_CLIENT_ID              Host-app client id (looks like `host_…`).
 *   BOXO_CLIENT_SECRET          Host-app secret key.
 *   BOXO_WEBHOOK_SECRET         Shared secret Boxo signs webhook payloads with.
 *   BOXO_EVENT_BRIDGE_URL       EataLyft endpoint Boxo delivers miniapp→host events to.
 *   BOXO_MINIAPP_APP_IDS        JSON map { esim, giftcards, games, billpay, hotels } of miniapp app_ids.
 *   BOXO_APP_ID_ESIM/_GIFTCARDS/_GAMES/_BILLPAY/_HOTELS
 *                               Per-category app ids; when set they override the JSON map.
 *   BOXO_MINIAPP_ID             Single shared miniapp id. Any category without an
 *                               explicit id falls back to it (with `{ category }`
 *                               metadata at launch). `EXPO_PUBLIC_BOXO_MINIAPP_ID`
 *                               is honoured as the same fallback when set server-side.
 *
 * BLOCKERS (spec §13): these do not exist in this environment. Until they are
 * provisioned and an integration is accepted in the Boxo dashboard, the adapter
 * returns 503.
 */
const required = ['BOXO_PLATFORM_URL', 'BOXO_CLIENT_ID', 'BOXO_CLIENT_SECRET'];

export interface BoxoConfig {
  readonly platformUrl: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly webhookSecret: string | undefined;
  readonly eventBridgeUrl: string | undefined;
  readonly miniappAppIds: Record<string, string>;
}

export function loadBoxoConfig(): BoxoConfig | null {
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    // Intentionally loud + non-fatal: features that need Boxo degrade to 503.
    // eslint-disable-next-line no-console
    console.warn('[boxo] unconfigured (missing env):', missing.join(', '));
    return null;
  }
  return {
    platformUrl: process.env.BOXO_PLATFORM_URL!.replace(/\/+$/, ''),
    clientId: process.env.BOXO_CLIENT_ID!,
    clientSecret: process.env.BOXO_CLIENT_SECRET!,
    webhookSecret: process.env.BOXO_WEBHOOK_SECRET || undefined,
    eventBridgeUrl: process.env.BOXO_EVENT_BRIDGE_URL || undefined,
    miniappAppIds: mergedAppIds(process.env.BOXO_MINIAPP_APP_IDS),
  };
}

function parseAppIds(raw: string | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

const CATEGORY_APP_ID_ENV: Record<string, string> = {
  esim: 'BOXO_APP_ID_ESIM',
  giftcards: 'BOXO_APP_ID_GIFTCARDS',
  games: 'BOXO_APP_ID_GAMES',
  billpay: 'BOXO_APP_ID_BILLPAY',
  hotels: 'BOXO_APP_ID_HOTELS',
};

/** Every Boxo service category the host may launch. */
export const BOXO_CATEGORIES = ['esim', 'giftcards', 'games', 'billpay', 'hotels'] as const;

/** The single shared miniapp id used as the per-category fallback ('' when unset). */
export function sharedBoxoMiniappId(): string {
  return process.env.BOXO_MINIAPP_ID?.trim() || process.env.EXPO_PUBLIC_BOXO_MINIAPP_ID?.trim() || '';
}

/**
 * JSON map merged with per-category env overrides (explicit env wins), then
 * any category still unset falls back to the single shared miniapp id.
 * Explicit per-category ids are never overwritten by the fallback.
 */
function mergedAppIds(raw: string | undefined): Record<string, string> {
  const merged = parseAppIds(raw);
  for (const [category, envKey] of Object.entries(CATEGORY_APP_ID_ENV)) {
    const value = process.env[envKey]?.trim();
    if (value) merged[category] = value;
  }
  const sharedId = sharedBoxoMiniappId();
  if (sharedId) {
    for (const category of BOXO_CATEGORIES) {
      if (!merged[category]) merged[category] = sharedId;
    }
  }
  return merged;
}

/** True only when the host-app credentials are present. */
export function isBoxoConfigured(): boolean {
  return loadBoxoConfig() !== null;
}

/** Platform root path for a given API group. */
export function boxoPlatformPath(): string {
  const cfg = loadBoxoConfig();
  if (!cfg) throw new Error('BOXO_NOT_CONFIGURED');
  return cfg.platformUrl;
}
