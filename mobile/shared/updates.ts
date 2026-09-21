/**
 * mobile/shared/updates.ts — force-update + OTA helpers (Phase 2).
 *
 * expo-updates is optional: without it these report unavailable and the app
 * runs normally. Backend contract (to add): GET /api/app/version →
 * { minBuild: number, latestBuild: number, message?: string } compared
 * against expo-constants `nativeBuildVersion`. Until then, OTA checks run
 * when expo-updates is installed; hard force-updates need the endpoint.
 * Install: npx expo install expo-updates expo-constants
 */
import Constants from 'expo-constants';

function optionalRequire(name: string): Record<string, never> | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    return require(name) as Record<string, never>;
  } catch {
    return null;
  }
}

export interface UpdateState {
  otaAvailable: boolean;
  forceUpdate: boolean;
  message: string | null;
}

/** Check EAS Update for a pending OTA bundle (no-op without the module). */
export async function checkOtaUpdate(): Promise<{ available: boolean }> {
  const mod = optionalRequire('expo-updates') as {
    checkForUpdateAsync?: () => Promise<{ isAvailable: boolean }>;
    fetchUpdateAsync?: () => Promise<void>;
    reloadAsync?: () => Promise<void>;
  } | null;
  if (!mod?.checkForUpdateAsync) return { available: false };
  try {
    const res = await mod.checkForUpdateAsync();
    return { available: !!res.isAvailable };
  } catch {
    return { available: false };
  }
}

/** Apply a fetched OTA update (requires a prior checkOtaUpdate hit). */
export async function applyOtaUpdate(): Promise<boolean> {
  const mod = optionalRequire('expo-updates') as {
    fetchUpdateAsync?: () => Promise<void>;
    reloadAsync?: () => Promise<void>;
  } | null;
  if (!mod?.fetchUpdateAsync || !mod?.reloadAsync) return false;
  try {
    await mod.fetchUpdateAsync();
    await mod.reloadAsync();
    return true;
  } catch {
    return false;
  }
}

/** Current native build number for force-update comparison. */
export function nativeBuildVersion(): number {
  const v = (Constants as unknown as { nativeBuildVersion?: string }).nativeBuildVersion;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
