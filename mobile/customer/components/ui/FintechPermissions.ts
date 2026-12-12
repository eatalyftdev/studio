import { PermissionsAndroid, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';

const STARTUP_PERM_KEY = 'eatalyft_startup_perms_prompted_v2';

try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch {
  // Safe fallback on web
}

export async function requestEssentialFintechPermissions(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const alreadyPrompted = await SecureStore.getItemAsync(STARTUP_PERM_KEY).catch(() => null);
    if (alreadyPrompted === 'true') return;
    await SecureStore.setItemAsync(STARTUP_PERM_KEY, 'true').catch(() => {});

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('eatalyft-alerts', {
        name: 'EataLyft Security & Activity',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#E31E24',
        enableVibrate: true,
      }).catch(() => {});

      await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        PermissionsAndroid.PERMISSIONS.READ_CONTACTS,
      ]).catch(() => {});
    }

    await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: true, allowSound: true },
    }).catch(() => {});
    await Location.requestForegroundPermissionsAsync().catch(() => {});
  } catch {
    // Non-blocking startup permission prompts
  }
}

export async function requestBiometricCameraPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
    return res === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export async function sendBrandedPushNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    let perms = await Notifications.getPermissionsAsync();
    if (perms.status !== 'granted') {
      perms = await Notifications.requestPermissionsAsync();
    }
    if (perms.status !== 'granted') return;

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        color: '#E31E24',
        ...(Platform.OS === 'android' ? { channelId: 'eatalyft-alerts' } : {}),
        data: data || {},
      },
      trigger: null,
    });
  } catch {
    // Non-blocking if device blocks local notifications
  }
}