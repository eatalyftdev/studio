'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { useSocket } from '@/hooks/use-socket';

interface BackgroundLocationOptions {
  enabled: boolean;
  userId: string;
  role: 'driver' | 'agent';
  /** Minimum metres moved before emitting a new update (default: 10) */
  minDistanceMetres?: number;
  /** Maximum interval between forced updates in ms (default: 5000) */
  maxIntervalMs?: number;
}

interface LocationSnapshot {
  latitude: number;
  longitude: number;
  accuracy: number;
  heading: number | null;
  speed: number | null;
  timestamp: number;
}

const GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15000,
  maximumAge: 3000,
};

function haversineMetres(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * useBackgroundLocation
 *
 * Continuously tracks the device position and emits `location:update` over
 * the Socket.IO connection. Adapts the emission rate based on movement to
 * conserve battery:
 *  - Emits immediately when the device moves > minDistanceMetres.
 *  - Forces an emission every maxIntervalMs even when stationary (heartbeat).
 *
 * Also registers a Background Sync tag so pending updates are flushed via
 * the Service Worker when the device comes back online.
 */
export function useBackgroundLocation({
  enabled,
  userId,
  role,
  minDistanceMetres = 10,
  maxIntervalMs = 5000,
}: BackgroundLocationOptions) {
  const { emitEvent, isConnected } = useSocket();
  const lastSnapshot = useRef<LocationSnapshot | null>(null);
  const lastEmitTime = useRef<number>(0);
  const watchIdRef = useRef<number | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emitLocation = useCallback(
    (snap: LocationSnapshot) => {
      emitEvent('location:update', {
        userId,
        role,
        latitude: snap.latitude,
        longitude: snap.longitude,
        accuracy: snap.accuracy,
        heading: snap.heading,
        speed: snap.speed,
        timestamp: snap.timestamp,
      });
      lastEmitTime.current = Date.now();
      lastSnapshot.current = snap;
    },
    [emitEvent, userId, role]
  );

  useEffect(() => {
    if (!enabled || !userId || typeof window === 'undefined' || !('geolocation' in navigator)) {
      return;
    }

    setIsTracking(true);
    setError(null);

    const onSuccess = (position: GeolocationPosition) => {
      const snap: LocationSnapshot = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy ?? 0,
        heading: position.coords.heading,
        speed: position.coords.speed,
        timestamp: position.timestamp,
      };

      const now = Date.now();
      const timeSinceLastEmit = now - lastEmitTime.current;
      const prev = lastSnapshot.current;

      // Always emit on first position
      if (!prev) {
        emitLocation(snap);
        return;
      }

      const distanceMoved = haversineMetres(prev.latitude, prev.longitude, snap.latitude, snap.longitude);
      const movedEnough = distanceMoved >= minDistanceMetres;
      const heartbeatDue = timeSinceLastEmit >= maxIntervalMs;

      if (movedEnough || heartbeatDue) {
        emitLocation(snap);
      }
    };

    const onError = (err: GeolocationPositionError) => {
      setError(err.message);
      // PERMISSION_DENIED (code 1) — don't retry, others may recover
      if (err.code !== 1) {
        // Attempt to re-register background sync for recovery
        if ('serviceWorker' in navigator && 'SyncManager' in window) {
          navigator.serviceWorker.ready.then((reg) => {
            (reg as any).sync?.register('location-sync').catch(() => {});
          });
        }
      }
    };

    watchIdRef.current = navigator.geolocation.watchPosition(onSuccess, onError, GEO_OPTIONS);

    // Register periodic background sync (where supported) so location updates
    // continue even when the app tab is not in focus.
    if ('serviceWorker' in navigator && 'PeriodicSyncManager' in window) {
      navigator.serviceWorker.ready.then(async (reg) => {
        try {
          await (reg as any).periodicSync?.register('location-sync', { minInterval: 15_000 });
        } catch {
          // PeriodicSync may require user permission on some browsers; non-fatal.
        }
      });
    }

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsTracking(false);
    };
  }, [enabled, userId, role, minDistanceMetres, maxIntervalMs, emitLocation]);

  return { isTracking, error };
}
