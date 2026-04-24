import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { emitLocationUpdate } from './socket';
import { ref as rtdbRef, set as rtdbSet, serverTimestamp as rtdbTs } from 'firebase/database';
import { rtdb } from './firebase';

export const LOCATION_TASK_NAME = 'eatalyft-background-location';

type TaskCtx = { userId: string; role: string };

let ctx: TaskCtx | null = null;

export function setBackgroundLocationContext(c: TaskCtx | null) {
  ctx = c;
}

if (!TaskManager.isTaskDefined(LOCATION_TASK_NAME)) {
  TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
    if (error) { console.warn('[bgLocation] task error', error); return; }
    const { locations } = (data || {}) as { locations: Location.LocationObject[] };
    if (!locations?.length || !ctx) return;
    const last = locations[locations.length - 1];
    const coords = { lat: last.coords.latitude, lng: last.coords.longitude };
    try {
      emitLocationUpdate(ctx.userId, ctx.role, coords);
      await rtdbSet(rtdbRef(rtdb, `live_locations/${ctx.role}/${ctx.userId}`), {
        ...coords,
        heading: last.coords.heading ?? null,
        speed: last.coords.speed ?? null,
        updatedAt: rtdbTs(),
      });
    } catch (e) {
      console.warn('[bgLocation] write failed', e);
    }
  });
}

export async function startBackgroundLocation(c: TaskCtx) {
  setBackgroundLocationContext(c);

  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return false;
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== 'granted') {
    console.warn('[bgLocation] background permission denied — falling back to foreground only');
    return false;
  }

  const isStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME).catch(() => false);
  if (isStarted) return true;

  await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
    accuracy: Location.Accuracy.High,
    timeInterval: 5000,
    distanceInterval: 15,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'EataLyft is sharing your location',
      notificationBody: 'You are online and receiving job requests.',
      notificationColor: '#DC2626',
    },
    pausesUpdatesAutomatically: false,
  });
  return true;
}

export async function stopBackgroundLocation() {
  setBackgroundLocationContext(null);
  const isStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME).catch(() => false);
  if (isStarted) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
  }
}
