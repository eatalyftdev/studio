/**
 * @fileOverview EataLyft Background Location Task — Expo / React Native
 *
 * SETUP (in your Expo app's root App.tsx or _layout.tsx):
 * ─────────────────────────────────────────────────────────────────────────────
 *   import { registerBackgroundLocationTask } from '@/lib/mobile/background-location-task';
 *   registerBackgroundLocationTask();  // call once before any navigation renders
 *
 * PERMISSIONS (app.json / app.config.js):
 * ─────────────────────────────────────────────────────────────────────────────
 *   "expo": {
 *     "plugins": [
 *       ["expo-location", {
 *         "locationAlwaysAndWhenInUsePermission":
 *           "EataLyft needs your location to dispatch nearby jobs to you.",
 *         "locationWhenInUsePermission":
 *           "EataLyft needs your location while you are active.",
 *         "isIosBackgroundLocationEnabled": true,
 *         "isAndroidBackgroundLocationEnabled": true
 *       }]
 *     ],
 *     "android": {
 *       "permissions": [
 *         "ACCESS_COARSE_LOCATION",
 *         "ACCESS_FINE_LOCATION",
 *         "ACCESS_BACKGROUND_LOCATION",
 *         "FOREGROUND_SERVICE",
 *         "FOREGROUND_SERVICE_LOCATION"
 *       ]
 *     }
 *   }
 *
 * USAGE (call from driver / agent dashboard screen):
 * ─────────────────────────────────────────────────────────────────────────────
 *   import { startBackgroundTracking, stopBackgroundTracking, requestLocationPermissions }
 *     from '@/lib/mobile/background-location-task';
 *
 *   // 1. Request permissions
 *   const granted = await requestLocationPermissions();
 *
 *   // 2. Start when driver goes online
 *   if (granted) await startBackgroundTracking({ userId, role, accessToken });
 *
 *   // 3. Stop when driver goes offline
 *   await stopBackgroundTracking();
 *
 * PACKAGES REQUIRED:
 *   npx expo install expo-location expo-task-manager
 */

import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

// ─── Constants ────────────────────────────────────────────────────────────────

const TASK_NAME = 'EATALYFT_BACKGROUND_LOCATION';

/** API base URL — set to your Next.js deployment URL */
const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'https://eatalyft.cm';

// ─── Task Definition (must be at module top-level, outside any component) ────

/**
 * Register the background task definition.
 * Call ONCE at app startup before any navigation renders.
 */
export function registerBackgroundLocationTask() {
  TaskManager.defineTask(TASK_NAME, async ({ data, error }: any) => {
    if (error) {
      console.error('[BGLocation] Task error:', error.message);
      return;
    }

    const locations: Location.LocationObject[] = data?.locations ?? [];
    if (!locations.length) return;

    // Read credentials stored by startBackgroundTracking
    const { userId, role, accessToken } = await getStoredCredentials();
    if (!userId || !accessToken) return;

    // Use the latest position only (reduces unnecessary API calls)
    const pos = locations[locations.length - 1];
    const { latitude, longitude } = pos.coords;
    const heading   = pos.coords.heading  ?? null;
    const speed     = pos.coords.speed != null ? pos.coords.speed * 3.6 : null; // m/s → km/h

    try {
      await fetch(`${API_BASE}/api/location/update`, {
        method:  'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ latitude, longitude, heading, speed, role, isOnline: true }),
      });
    } catch (err) {
      // Background task — silently fail; next tick will retry
    }
  });
}

// ─── Credentials storage (AsyncStorage shim) ─────────────────────────────────

let _memStore: { userId: string; role: string; accessToken: string } | null = null;

async function getStoredCredentials() {
  // If in memory, use that (same process lifecycle)
  if (_memStore) return _memStore;

  // Try AsyncStorage as a fallback (import lazily to avoid issues in web)
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    const raw = await AsyncStorage.getItem('eal_bg_creds');
    if (raw) return JSON.parse(raw);
  } catch { /* noop */ }

  return { userId: '', role: '', accessToken: '' };
}

async function storeCredentials(creds: { userId: string; role: string; accessToken: string }) {
  _memStore = creds;
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    await AsyncStorage.setItem('eal_bg_creds', JSON.stringify(creds));
  } catch { /* noop */ }
}

async function clearCredentials() {
  _memStore = null;
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    await AsyncStorage.removeItem('eal_bg_creds');
  } catch { /* noop */ }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface TrackingOptions {
  userId:      string;
  role:        'driver' | 'delivery_agent' | 'agent' | 'handyman' | 'nanny';
  accessToken: string;
  /** How far (metres) the device must move before triggering an update. Default: 10 */
  distanceInterval?: number;
  /** How often (ms) to trigger an update regardless of movement. Default: 10 000 */
  timeInterval?: number;
}

/**
 * Request foreground + background location permissions.
 * Returns true if both are granted.
 */
export async function requestLocationPermissions(): Promise<boolean> {
  // Foreground first
  const { status: fg } = await Location.requestForegroundPermissionsAsync();
  if (fg !== 'granted') return false;

  // Background (Android 11+ requires a separate prompt after foreground)
  const { status: bg } = await Location.requestBackgroundPermissionsAsync();
  return bg === 'granted';
}

/**
 * Start continuous background location tracking.
 * Starts a foreground service notification on Android automatically.
 */
export async function startBackgroundTracking(opts: TrackingOptions): Promise<boolean> {
  const {
    userId, role, accessToken,
    distanceInterval = 10,
    timeInterval     = 10_000,
  } = opts;

  // Store credentials so the background task can read them
  await storeCredentials({ userId, role, accessToken });

  // Don't double-start
  const isRunning = await Location.hasStartedLocationUpdatesAsync(TASK_NAME).catch(() => false);
  if (isRunning) return true;

  try {
    await Location.startLocationUpdatesAsync(TASK_NAME, {
      accuracy:          Location.Accuracy.High,
      distanceInterval,
      timeInterval,
      // Android foreground service notification
      foregroundService: {
        notificationTitle: 'EataLyft GPS Active',
        notificationBody:  'Your location is being shared with the dispatch system.',
        notificationColor: '#f20d0d',
      },
      // iOS background modes (requires UIBackgroundModes: location in Info.plist via expo config)
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      activityType: Location.ActivityType.AutomotiveNavigation,
    });
    return true;
  } catch (err: any) {
    console.error('[BGLocation] Failed to start:', err.message);
    return false;
  }
}

/**
 * Stop background location tracking and clear stored credentials.
 */
export async function stopBackgroundTracking(): Promise<void> {
  await clearCredentials();
  const isRunning = await Location.hasStartedLocationUpdatesAsync(TASK_NAME).catch(() => false);
  if (isRunning) {
    await Location.stopLocationUpdatesAsync(TASK_NAME).catch(() => {});
  }
}

/**
 * Check whether background tracking is currently active.
 */
export async function isBackgroundTrackingActive(): Promise<boolean> {
  return Location.hasStartedLocationUpdatesAsync(TASK_NAME).catch(() => false);
}
