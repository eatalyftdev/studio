/**
 * @fileOverview EataLyft Mobile Background Location
 *
 * Three-channel GPS update strategy (mirrors the web PWA approach):
 *   1. Socket.IO  `location:update`        — connected, low-latency
 *   2. Firebase RTDB `live_locations/…`    — legacy real-time path
 *   3. HTTP POST  `/api/location/update`   — durable; feeds Supabase Realtime
 *      (authenticated with the stored Firebase ID token / v2 access token)
 *
 * The background TaskManager task reads credentials from AsyncStorage so it
 * can write even when the app is suspended.
 *
 * IMPORTANT: This module must be imported at the root layout (_layout.tsx)
 * BEFORE any navigation renders so the TaskManager task definition is
 * registered at app startup.
 */

import * as Location   from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage     from '@react-native-async-storage/async-storage';
import { emitLocationUpdate }                                 from './socket';
import { ref as rtdbRef, set as rtdbSet, serverTimestamp as rtdbTs } from 'firebase/database';
import { rtdb } from './firebase';

// ─── Constants ────────────────────────────────────────────────────────────────

export const LOCATION_TASK_NAME = 'eatalyft-background-location';

const API_BASE    = process.env.EXPO_PUBLIC_API_URL ?? 'https://eatalyft.cm';
const CREDS_KEY   = 'eal_bg_creds';    // AsyncStorage key for credentials
const TOKEN_KEY   = 'eal_access_token'; // AsyncStorage key for auth token

// ─── In-memory context (same process lifecycle) ───────────────────────────────

type TaskCtx = { userId: string; role: string };

let _ctx: TaskCtx | null = null;

export function setBackgroundLocationContext(c: TaskCtx | null) {
  _ctx = c;
}

// ─── Auth token helpers ───────────────────────────────────────────────────────

/**
 * Persist the auth token so the background task can authenticate HTTP POSTs.
 * Call this after login and before startBackgroundLocation.
 */
export async function storeAuthToken(token: string): Promise<void> {
  try {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } catch { /* non-fatal */ }
}

async function readAuthToken(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

// ─── HTTP helper (fire-and-forget) ───────────────────────────────────────────

async function postLocationUpdate(opts: {
  userId: string;
  role: string;
  latitude: number;
  longitude: number;
  heading: number | null;
  speedKmh: number | null;
  token: string | null;
}): Promise<void> {
  if (!opts.token) return;
  try {
    await fetch(`${API_BASE}/api/location/update`, {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${opts.token}`,
      },
      body: JSON.stringify({
        latitude:  opts.latitude,
        longitude: opts.longitude,
        heading:   opts.heading,
        speed:     opts.speedKmh,
        role:      opts.role,
        isOnline:  true,
      }),
    });
  } catch {
    // Background task — silent fail; next tick will retry
  }
}

// ─── Task Definition ──────────────────────────────────────────────────────────
// Must be at module top-level and registered before any navigation renders.

if (!TaskManager.isTaskDefined(LOCATION_TASK_NAME)) {
  TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }: any) => {
    if (error) {
      console.warn('[bgLocation] task error:', error.message);
      return;
    }

    const locations: Location.LocationObject[] = (data as any)?.locations ?? [];
    if (!locations.length) return;

    // Resolve context (in-memory preferred, AsyncStorage fallback for resume)
    let userId = _ctx?.userId ?? '';
    let role   = _ctx?.role   ?? '';
    if (!userId) {
      try {
        const raw = await AsyncStorage.getItem(CREDS_KEY);
        if (raw) ({ userId, role } = JSON.parse(raw));
      } catch { /* ignore */ }
    }
    if (!userId) return;

    const last      = locations[locations.length - 1];
    const latitude  = last.coords.latitude;
    const longitude = last.coords.longitude;
    const heading   = last.coords.heading  ?? null;
    const speedKmh  = last.coords.speed != null ? last.coords.speed * 3.6 : null;
    const coords    = { lat: latitude, lng: longitude };

    const token = await readAuthToken();

    // ① Socket.IO (connected path)
    try { emitLocationUpdate(userId, role, coords); } catch { /* ignore */ }

    // ② Firebase RTDB (legacy real-time path)
    try {
      await rtdbSet(rtdbRef(rtdb, `live_locations/${role}/${userId}`), {
        lat: latitude,
        lng: longitude,
        heading,
        speed: speedKmh,
        updatedAt: rtdbTs(),
      });
    } catch { /* ignore */ }

    // ③ HTTP POST → /api/location/update → Supabase Realtime
    await postLocationUpdate({ userId, role, latitude, longitude, heading, speedKmh, token });
  });
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface StartBgLocationOptions {
  userId:             string;
  role:               string;
  /** Firebase ID token or v2 access token for HTTP POST authentication */
  accessToken?:       string;
  distanceInterval?:  number; // metres, default 15
  timeInterval?:      number; // ms, default 5000
}

/**
 * Request foreground + background location permissions from the OS.
 * Returns true only when both are granted.
 */
export async function requestLocationPermissions(): Promise<boolean> {
  const { status: fg } = await Location.requestForegroundPermissionsAsync();
  if (fg !== 'granted') return false;

  const { status: bg } = await Location.requestBackgroundPermissionsAsync();
  return bg === 'granted';
}

/**
 * Start background GPS tracking.
 * - Persists credentials to AsyncStorage for task revival after process kill.
 * - Returns false (not an error) if background permission is denied; the task
 *   will still track while the app is in foreground.
 */
export async function startBackgroundLocation(opts: StartBgLocationOptions): Promise<boolean> {
  const { userId, role, accessToken, distanceInterval = 15, timeInterval = 5_000 } = opts;

  // Persist context
  setBackgroundLocationContext({ userId, role });
  try {
    await AsyncStorage.setItem(CREDS_KEY, JSON.stringify({ userId, role }));
  } catch { /* non-fatal */ }

  if (accessToken) await storeAuthToken(accessToken);

  // Foreground permission is required at minimum
  const { status: fg } = await Location.requestForegroundPermissionsAsync();
  if (fg !== 'granted') return false;

  // Background permission (separate OS dialog on Android 11+)
  const { status: bg } = await Location.requestBackgroundPermissionsAsync();
  const hasBackground = bg === 'granted';
  if (!hasBackground) {
    console.warn('[bgLocation] background permission denied — tracking in foreground only');
  }

  const isRunning = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME).catch(() => false);
  if (isRunning) return hasBackground;

  await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
    accuracy:                        Location.Accuracy.High,
    timeInterval,
    distanceInterval,
    showsBackgroundLocationIndicator: true,
    pausesUpdatesAutomatically:       false,
    activityType:                     Location.ActivityType.AutomotiveNavigation,
    // Android foreground service notification — required for background tracking
    foregroundService: {
      notificationTitle: 'EataLyft GPS Active',
      notificationBody:  'Your location is being shared with the dispatch system.',
      notificationColor: '#DC2626',
    },
  });

  return hasBackground;
}

/**
 * Stop background GPS tracking and clear stored credentials.
 */
export async function stopBackgroundLocation(): Promise<void> {
  setBackgroundLocationContext(null);
  try { await AsyncStorage.removeItem(CREDS_KEY); } catch { /* non-fatal */ }

  const isRunning = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME).catch(() => false);
  if (isRunning) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME).catch(() => {});
  }
}

/**
 * Returns true if the background task is currently running.
 */
export async function isBackgroundLocationActive(): Promise<boolean> {
  return Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME).catch(() => false);
}
