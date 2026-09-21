/**
 * lib/push.ts — realtor Expo push lifecycle (Phase 4).
 * Mirrors mobile/shared/push.ts. Registers only when permission is already
 * granted (pre-prompt owns the ask); Android channels per category.
 */
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { api } from './api';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://eatalyft.cm';
void BASE_URL;

export function configureForegroundHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export async function ensureAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const channels: Array<{ id: string; name: string; importance: Notifications.AndroidImportance }> = [
    { id: 'orders-urgent', name: 'Urgent orders', importance: Notifications.AndroidImportance.MAX },
    { id: 'orders', name: 'Orders', importance: Notifications.AndroidImportance.HIGH },
    { id: 'listings', name: 'Listings', importance: Notifications.AndroidImportance.DEFAULT },
    { id: 'messages', name: 'Messages', importance: Notifications.AndroidImportance.HIGH },
    { id: 'payments', name: 'Payments', importance: Notifications.AndroidImportance.HIGH },
    { id: 'system', name: 'System', importance: Notifications.AndroidImportance.DEFAULT },
  ];
  for (const c of channels) {
    await Notifications.setNotificationChannelAsync(c.id, {
      name: c.name,
      importance: c.importance,
      lightColor: '#DC2626',
    }).catch(() => {});
  }
}

export async function registerRealtorPush(): Promise<string | null> {
  try {
    if (!Device.isDevice) return null;
    const perms = await Notifications.getPermissionsAsync();
    if (perms.status !== 'granted') return null;
    await ensureAndroidChannels();
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ?? (Constants as { easConfig?: { projectId?: string } })?.easConfig?.projectId;
    if (!projectId) return null;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await api.post('/api/notifications/tokens', {
      platform: Platform.OS as 'ios' | 'android',
      kind: 'expo',
      token,
      app: 'realtor',
    }).catch(() => {});
    return token;
  } catch {
    return null;
  }
}
