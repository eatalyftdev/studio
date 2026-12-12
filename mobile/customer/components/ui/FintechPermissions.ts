import { PermissionsAndroid, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';

const STARTUP_PERM_KEY = 'eatalyft_startup_perms_prompted_v1';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function requestEssentialFintechPermissions(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const alreadyPrompted = await SecureStore.getItemAsync(STARTUP_PERM_KEY).catch(() => null);
    if (alreadyPrompted === 'true') return;
    await SecureStore.setItemAsync(STARTUP_PERM_KEY, 'true').catch(() => {});

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('eatalyft-alerts', {
        name: 'EataLyft Security & Activity',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 180, 100, 180],
        lightColor: '#E31E24',
      }).catch(() => {});

      await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        PermissionsAndroid.PERMISSIONS.READ_CONTACTS,
      ]).catch(() => {});
    }

    await Notifications.requestPermissionsAsync().catch(() => {});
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
    const perms = await Notifications.getPermissionsAsync();
    if (perms.status !== 'granted') return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        color: '#E31E24',
        data: data || {},
      },
      trigger: null,
    });
  } catch {
    // Ignore notification scheduling errors on unsupported simulators
  }
}