import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const DISTINCT_ID_KEY = 'eatalyft.posthog.distinct_id';
const HOST = (process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com').replace(/\/$/, '');
const API_KEY = (process.env.EXPO_PUBLIC_POSTHOG_KEY || '').trim();

let distinctIdPromise: Promise<string> | null = null;

function newDistinctId(): string {
  return `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
}

async function getDistinctId(): Promise<string> {
  if (!distinctIdPromise) {
    distinctIdPromise = (async () => {
      const stored = await AsyncStorage.getItem(DISTINCT_ID_KEY);
      if (stored) return stored;
      const created = newDistinctId();
      await AsyncStorage.setItem(DISTINCT_ID_KEY, created);
      return created;
    })();
  }
  return distinctIdPromise;
}

async function send(event: string, properties: Record<string, unknown> = {}, distinctId?: string): Promise<void> {
  if (!API_KEY) return;
  try {
    const id = distinctId || await getDistinctId();
    await fetch(`${HOST}/capture/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: API_KEY,
        event,
        distinct_id: id,
        properties: {
          $lib: 'eatalyft-expo',
          $lib_version: '1.0.0',
          app_platform: Platform.OS,
          app_version: Constants.expoConfig?.version || 'unknown',
          ...properties,
        },
      }),
    });
  } catch {
    // Analytics must never interrupt a customer journey.
  }
}

export function initMobileAnalytics(): void {
  void send('mobile_app_opened');
}

export function identifyMobileUser(uid: string, role?: string): void {
  if (!uid) return;
  void send('$identify', {
    $anon_distinct_id: undefined,
    $set: { user_role: role || 'customer', app: 'customer' },
  }, uid);
}

export function captureMobileEvent(event: string, properties: Record<string, unknown> = {}): void {
  void send(event, properties);
}

export function captureMobileException(error: unknown, context: Record<string, unknown> = {}): void {
  const value = error instanceof Error ? error : new Error(String(error));
  void send('mobile_app_exception', {
    error_name: value.name,
    error_message: value.message.slice(0, 500),
    error_stack: value.stack?.slice(0, 3000),
    ...context,
  });
}
