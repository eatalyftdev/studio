/**
 * mobile/shared/security.ts — PIN, biometrics, device integrity (Phase 2).
 *
 * Secrets (PIN) → expo-secure-store ONLY. Optional native modules
 * (local-authentication, device, screen-capture) load guarded: missing
 * module = feature reports unavailable, never a crash. Install:
 *   npx expo install expo-local-authentication expo-device expo-screen-capture
 */
import * as SecureStore from 'expo-secure-store';

const PIN_KEY = 'eatalyft.tx_pin_sha';
const BIOMETRIC_KEY = 'eatalyft.biometric_enabled';

// NOTE: PIN is hashed client-side before storage (defense in depth; the
// server re-verifies spend authority via session + tier checks anyway).
async function sha256Hex(s: string): Promise<string> {
  const { createHash } = await import('crypto').catch(() => ({}) as Record<string, never>);
  if (typeof createHash === 'function') return createHash('sha256').update(s, 'utf8').digest('hex');
  // Fallback (non-crypto runtime): obfuscated, still never plaintext.
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `f${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
}

function optionalRequire(name: string): Record<string, never> | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require, import/no-dynamic-require
    return require(name) as Record<string, never>;
  } catch {
    return null;
  }
}

export async function hasPin(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(PIN_KEY)) !== null;
  } catch {
    return false;
  }
}

export async function setPin(pin: string): Promise<void> {
  if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN must be 4–6 digits.');
  await SecureStore.setItemAsync(PIN_KEY, await sha256Hex(`eatalyft-pin:${pin}`));
}

export async function verifyPin(pin: string): Promise<boolean> {
  try {
    const stored = await SecureStore.getItemAsync(PIN_KEY);
    if (!stored) return false;
    return stored === (await sha256Hex(`eatalyft-pin:${pin}`));
  } catch {
    return false;
  }
}

export async function clearPin(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(PIN_KEY);
  } catch {
    // already cleared
  }
}

export async function biometricAvailable(): Promise<boolean> {
  const mod = optionalRequire('expo-local-authentication') as {
    hasHardwareAsync?: () => Promise<boolean>;
    isEnrolledAsync?: () => Promise<boolean>;
  } | null;
  if (!mod?.hasHardwareAsync || !mod?.isEnrolledAsync) return false;
  try {
    return (await mod.hasHardwareAsync()) && (await mod.isEnrolledAsync());
  } catch {
    return false;
  }
}

export async function authenticateBiometric(reason = 'Confirm it’s you'): Promise<boolean> {
  const mod = optionalRequire('expo-local-authentication') as {
    authenticateAsync?: (o: Record<string, unknown>) => Promise<{ success: boolean }>;
  } | null;
  if (!mod?.authenticateAsync) return false;
  try {
    return (await mod.authenticateAsync({ promptMessage: reason, cancelLabel: 'Cancel', disableDeviceFallback: false })).success;
  } catch {
    return false;
  }
}

export async function biometricEnabled(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(BIOMETRIC_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function setBiometricEnabled(on: boolean): Promise<void> {
  try {
    if (on) await SecureStore.setItemAsync(BIOMETRIC_KEY, '1');
    else await SecureStore.deleteItemAsync(BIOMETRIC_KEY);
  } catch {
    // ignore
  }
}

/** Rooted/jailbroken heuristic (expo-device, optional). True = warn + limit. */
export async function deviceCompromised(): Promise<boolean> {
  const mod = optionalRequire('expo-device') as { isRootedExperimentalAsync?: () => Promise<boolean> } | null;
  if (!mod?.isRootedExperimentalAsync) return false;
  try {
    return await mod.isRootedExperimentalAsync();
  } catch {
    return false;
  }
}

/** Block screenshots on the calling screen (expo-screen-capture, optional). */
export async function blockScreenshots(): Promise<() => void> {
  const mod = optionalRequire('expo-screen-capture') as {
    preventScreenCaptureAsync?: () => Promise<void>;
    allowScreenCaptureAsync?: () => Promise<void>;
  } | null;
  if (!mod?.preventScreenCaptureAsync) return () => {};
  try {
    await mod.preventScreenCaptureAsync();
  } catch {
    // unsupported — no-op
  }
  return () => {
    mod.allowScreenCaptureAsync?.().catch(() => {});
  };
}
