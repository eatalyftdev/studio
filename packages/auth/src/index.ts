/**
 * @eatalyft/auth — session helpers. Secrets → expo-secure-store ONLY
 * (never AsyncStorage). Biometrics via expo-local-authentication when
 * installed; guarded dynamic require so web/tests don't break.
 */
import * as SecureStore from 'expo-secure-store';

const ID_TOKEN_KEY = 'eatalyft.id_token';
const REFRESH_TOKEN_KEY = 'eatalyft.refresh_token';

export async function saveSession(idToken: string, refreshToken?: string): Promise<void> {
  await SecureStore.setItemAsync(ID_TOKEN_KEY, idToken);
  if (refreshToken) await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
}

export async function loadIdToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(ID_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(ID_TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  } catch {
    // already cleared
  }
}

export interface BiometricState {
  available: boolean;
  enrolled: boolean;
}

/** Best-effort biometrics probe (false when module/app build lacks it). */
export async function biometricState(): Promise<BiometricState> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-local-authentication') as {
      hasHardwareAsync: () => Promise<boolean>;
      isEnrolledAsync: () => Promise<boolean>;
    };
    const [available, enrolled] = await Promise.all([mod.hasHardwareAsync(), mod.isEnrolledAsync()]);
    return { available, enrolled };
  } catch {
    return { available: false, enrolled: false };
  }
}

export async function authenticateBiometric(prompt = 'Confirm it’s you'): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-local-authentication') as {
      authenticateAsync: (opts: Record<string, unknown>) => Promise<{ success: boolean }>;
    };
    const res = await mod.authenticateAsync({ promptMessage: prompt, cancelLabel: 'Cancel', disableDeviceFallback: false });
    return res.success;
  } catch {
    return false;
  }
}
