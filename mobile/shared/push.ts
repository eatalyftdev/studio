/**
 * mobile/shared/push.ts — shared Expo push lifecycle (Phase 2).
 *
 * registerForPushNotifications(): permission (no prompt here — screens show
 * the contextual pre-prompt first, Phase 5) → Android channels per category
 * → Expo token (EAS projectId) → POST /api/notifications/tokens.
 * setupPushListeners(): foreground banner + tap → eatalyft:// deep link.
 * revokePushToken(): logout path.
 *
 * Each app calls registerForPushNotifications({ app: 'customer' }) after auth
 * and setupPushListeners() once at root layout. Reference wiring: customer
 * login (Phase 2); driver/vendor/agent/realtor adopt the same two calls.
 */
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from './firebase';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://eatalyft.cm';
const PUSH_TOKEN_KEY = 'eatalyft.push.expo_token';

export type PushApp = 'customer' | 'driver' | 'vendor' | 'agent' | 'realtor';

const CHANNELS: Array<{
  id: string;
  name: string;
  importance: Notifications.AndroidImportance;
  vibrationPattern?: number[];
}> = [
  { id: 'orders-urgent', name: 'Urgent orders', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [300, 100, 300, 100, 300] },
  { id: 'orders', name: 'Orders', importance: Notifications.AndroidImportance.HIGH },
  { id: 'listings', name: 'Listings', importance: Notifications.AndroidImportance.DEFAULT },
  { id: 'messages', name: 'Messages', importance: Notifications.AndroidImportance.HIGH },
  { id: 'payments', name: 'Payments', importance: Notifications.AndroidImportance.HIGH },
  { id: 'system', name: 'System', importance: Notifications.AndroidImportance.DEFAULT },
];

export async function ensureAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  for (const c of CHANNELS) {
    await Notifications.setNotificationChannelAsync(c.id, {
      name: c.name,
      importance: c.importance,
      vibrationPattern: c.vibrationPattern,
      lightColor: '#005C55',
    }).catch(() => {});
  }
}

/** Foreground handler: show banner + badge (call once at root layout). */
export function configureForegroundHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      // expo-notifications 0.29 still requires shouldShowAlert on the
      // NotificationBehavior contract; keep it in sync with shouldShowBanner.
      shouldShowAlert: true,
    }),
  });
}

async function postToken(app: PushApp, token: string, platform: 'ios' | 'android'): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('A signed-in Firebase user is required to register a push token.');
  const idToken = await user.getIdToken();
  const response = await fetch(`${API_URL}/api/notifications/tokens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ platform, kind: 'expo', token, app }),
  });
  if (!response.ok) throw new Error(`Push token registration failed (${response.status}).`);
}

/**
 * Register for remote push. Returns the Expo token or null.
 * Does NOT request permission — the caller shows the pre-prompt first and
 * only calls this after the user accepts (or permission is already granted).
 */
export async function registerForPushNotifications(app: PushApp): Promise<string | null> {
  try {
    if (!Device.isDevice) return null; // simulators cannot receive remote push
    const perms = await Notifications.getPermissionsAsync();
    if (perms.status !== 'granted') return null;
    await ensureAndroidChannels();
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ?? (Constants as { easConfig?: { projectId?: string } })?.easConfig?.projectId;
    if (!projectId) return null;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await postToken(app, token, Platform.OS as 'ios' | 'android');
    await AsyncStorage.setItem(PUSH_TOKEN_KEY, token).catch(() => {});
    return token;
  } catch {
    return null;
  }
}

/** Ask the OS for permission (called from the contextual pre-prompt accept). */
export async function requestPushPermission(): Promise<boolean> {
  try {
    const res = await Notifications.requestPermissionsAsync();
    return res.status === 'granted';
  } catch {
    return false;
  }
}

/** Tap handling: data.deepLink (eatalyft://…) → router. Wire with expo-router. */
export function onNotificationTap(router: { push: (href: string) => void }): { remove: () => void } {
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const deepLink = (response.notification.request.content.data as { deepLink?: unknown })?.deepLink;
    if (typeof deepLink === 'string' && deepLink.startsWith('eatalyft://')) {
      const path = deepLink.replace('eatalyft://', '/');
      router.push(path);
    }
  });
  return { remove: () => sub.remove() };
}

export async function revokePushToken(token: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const idToken = await user.getIdToken();
  const response = await fetch(`${API_URL}/api/notifications/tokens`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ token }),
  });
  if (!response.ok) throw new Error(`Push token revocation failed (${response.status}).`);
}

/** Revoke the currently registered device token before Firebase sign-out. */
export async function revokeCurrentPushToken(): Promise<void> {
  const token = await AsyncStorage.getItem(PUSH_TOKEN_KEY).catch(() => null);
  if (!token) return;
  await revokePushToken(token);
  await AsyncStorage.removeItem(PUSH_TOKEN_KEY).catch(() => {});
}
