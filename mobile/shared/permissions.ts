/**
 * mobile/shared/permissions.ts — contextual pre-prompts (Phase 5).
 *
 * Same pattern as the PWA PromptManager: explain first (Alert sheet),
 * native dialog only on accept, "not now" respected, and a Settings
 * deep-link when the OS permission is permanently denied.
 */
import { Alert, Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { registerForPushNotifications, type PushApp } from './push';

export interface PrePromptCopy {
  title: string;
  body: string;
  allowLabel?: string;
  laterLabel?: string;
}

function openAppSettings(): void {
  Linking.openSettings().catch(() => {});
}

/**
 * Push pre-prompt → native request → register. Returns the Expo token or null.
 * Call at meaningful moments (post-login, post-order), never on app launch.
 */
export async function ensurePushWithPrePrompt(app: PushApp, copy: PrePromptCopy): Promise<string | null> {
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === 'granted') {
      return registerForPushNotifications(app);
    }
    // Permanently denied (iOS: denied; Android 13+: denied + no rationale) → settings link.
    if (existing.status === 'denied' && Platform.OS === 'ios') {
      return new Promise((resolve) => {
        Alert.alert(copy.title, `${copy.body}\n\nNotifications are off — enable them in Settings.`, [
          { text: copy.laterLabel ?? 'Not now', style: 'cancel', onPress: () => resolve(null) },
          {
            text: 'Open Settings',
            onPress: () => {
              openAppSettings();
              resolve(null);
            },
          },
        ]);
      });
    }
    return new Promise((resolve) => {
      Alert.alert(copy.title, copy.body, [
        { text: copy.laterLabel ?? 'Not now', style: 'cancel', onPress: () => resolve(null) },
        {
          text: copy.allowLabel ?? 'Enable alerts',
          onPress: async () => {
            try {
              const res = await Notifications.requestPermissionsAsync();
              if (res.status === 'granted') {
                resolve(await registerForPushNotifications(app));
              } else {
                resolve(null);
              }
            } catch {
              resolve(null);
            }
          },
        },
      ]);
    });
  } catch {
    return null;
  }
}

/**
 * Location pre-prompt → expo-location request (caller passes the requester).
 * Keeps the native dialog behind an explanation + settings escape hatch.
 */
export async function withLocationPrePrompt(
  copy: PrePromptCopy,
  request: () => Promise<boolean>,
): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(copy.title, copy.body, [
      { text: copy.laterLabel ?? 'Not now', style: 'cancel', onPress: () => resolve(false) },
      {
        text: copy.allowLabel ?? 'Allow',
        onPress: async () => {
          try {
            const ok = await request();
            if (!ok) {
              Alert.alert(copy.title, 'Location is off — enable it in Settings for automatic city detection.', [
                { text: 'Later', style: 'cancel', onPress: () => resolve(false) },
                { text: 'Open Settings', onPress: () => { openAppSettings(); resolve(false); } },
              ]);
              return;
            }
            resolve(true);
          } catch {
            resolve(false);
          }
        },
      },
    ]);
  });
}
