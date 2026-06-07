'use client';

/**
 * @fileOverview useBackgroundLocation — Web PWA background location tracker.
 *
 * Tracks the device GPS position via watchPosition and sends updates via:
 *  1. Socket.IO  `location:update` event  (low-latency, connected)
 *  2. HTTP POST  `/api/location/update`   (durable, hits Supabase Realtime)
 *  3. IndexedDB  queue                    (offline — flushed by the Service Worker)
 *
 * Adaptive emission: emits immediately when the device moves ≥ minDistanceMetres,
 * or at most every maxIntervalMs as a heartbeat when stationary.
 *
 * Service Worker integration:
 *  - Stores the auth token in IndexedDB `eatalyft-auth` so the SW can read it
 *    when flushing the location queue while the tab is in background / offline.
 *  - Registers a PeriodicSync tag `location-sync` (Chrome Android, installed PWA).
 *  - Shows a persistent notification to keep Chrome Android's SW alive while
 *    the driver is active.
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import { useSocket } from '@/hooks/use-socket';

// ─── Types ────────────────────────────────────────────────────────────────────

interface BackgroundLocationOptions {
  enabled: boolean;
  userId: string;
  role: 'driver' | 'agent' | 'delivery_agent' | 'handyman' | 'nanny';
  /** Auth token for the HTTP POST (Firebase ID token or v2 access token) */
  accessToken?: string;
  /** Minimum metres moved before emitting a new update (default: 10) */
  minDistanceMetres?: number;
  /** Maximum interval between forced updates in ms (default: 8000) */
  maxIntervalMs?: number;
}

interface LocationSnapshot {
  latitude:  number;
  longitude: number;
  accuracy:  number;
  heading:   number | null;
  speed:     number | null;
  timestamp: number;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15_000,
  maximumAge: 3_000,
};

const IDB_AUTH_DB    = 'eatalyft-auth';
const IDB_AUTH_STORE = 'tokens';
const IDB_LOC_DB     = 'eatalyft-location-queue';
const IDB_LOC_STORE  = 'locations';

// ─── IndexedDB helpers ────────────────────────────────────────────────────────

async function openIdb(name: string, version: number, stores: string[]): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      for (const store of stores) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { autoIncrement: true });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

/** Store the auth token in IndexedDB so the SW can read it. */
async function persistAuthToken(userId: string, role: string, token: string): Promise<void> {
  try {
    const db = await openIdb(IDB_AUTH_DB, 1, [IDB_AUTH_STORE]);
    const tx = db.transaction(IDB_AUTH_STORE, 'readwrite');
    tx.objectStore(IDB_AUTH_STORE).put({ userId, role, token, savedAt: Date.now() }, 'current');
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror    = () => rej(tx.error);
    });
    db.close();
  } catch { /* non-fatal */ }
}

/** Queue a location update for SW background flush. */
async function enqueueLocation(snap: LocationSnapshot, userId: string, role: string): Promise<void> {
  try {
    const db = await openIdb(IDB_LOC_DB, 1, [IDB_LOC_STORE]);
    const tx = db.transaction(IDB_LOC_STORE, 'readwrite');
    tx.objectStore(IDB_LOC_STORE).add({ ...snap, userId, role, queuedAt: Date.now() });
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror    = () => rej(tx.error);
    });
    db.close();
  } catch { /* non-fatal */ }
}

// ─── Utility ──────────────────────────────────────────────────────────────────

function haversineMetres(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R    = 6_371_000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Show a persistent "GPS Active" notification to keep the SW alive in Chrome Android. */
async function showGpsNotification() {
  if (!('serviceWorker' in navigator) || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification('📍 EataLyft GPS Active', {
      body:    'Your location is being shared with the dispatch system.',
      icon:    '/icons/icon-192x192.png',
      badge:   '/icons/icon-192x192.png',
      tag:     'gps-active',
      silent:  true,
      // @ts-ignore — requireInteraction not in all TS lib versions
      requireInteraction: false,
    });
  } catch { /* non-fatal */ }
}

async function clearGpsNotification() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg   = await navigator.serviceWorker.ready;
    const notifs = await reg.getNotifications({ tag: 'gps-active' });
    notifs.forEach(n => n.close());
  } catch { /* non-fatal */ }
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useBackgroundLocation({
  enabled,
  userId,
  role,
  accessToken,
  minDistanceMetres = 10,
  maxIntervalMs     = 8_000,
}: BackgroundLocationOptions) {
  const { emitEvent, isConnected } = useSocket();
  const lastSnapshot   = useRef<LocationSnapshot | null>(null);
  const lastEmitTime   = useRef<number>(0);
  const watchIdRef     = useRef<number | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const [error,      setError]      = useState<string | null>(null);

  // Persist auth token into IndexedDB for SW access
  useEffect(() => {
    if (enabled && userId && accessToken) {
      persistAuthToken(userId, role, accessToken);
    }
  }, [enabled, userId, role, accessToken]);

  // ── HTTP POST to /api/location/update ───────────────────────────────────────
  const postLocation = useCallback(
    async (snap: LocationSnapshot) => {
      if (!accessToken) return;
      try {
        const res = await fetch('/api/location/update', {
          method:  'POST',
          headers: {
            'Content-Type':  'application/json',
            'Authorization': `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            latitude:  snap.latitude,
            longitude: snap.longitude,
            heading:   snap.heading,
            speed:     snap.speed != null ? snap.speed * 3.6 : null, // m/s → km/h
            isOnline:  true,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } catch {
        // Network failed — queue for SW background sync
        await enqueueLocation(snap, userId, role);
        if ('serviceWorker' in navigator && 'SyncManager' in window) {
          navigator.serviceWorker.ready
            .then(reg => (reg as any).sync?.register('location-sync'))
            .catch(() => {});
        }
      }
    },
    [accessToken, userId, role],
  );

  // ── Emit via Socket.IO ───────────────────────────────────────────────────────
  const emitOverSocket = useCallback(
    (snap: LocationSnapshot) => {
      if (!isConnected) return;
      emitEvent('location:update', {
        userId, role,
        latitude:  snap.latitude,
        longitude: snap.longitude,
        accuracy:  snap.accuracy,
        heading:   snap.heading,
        speed:     snap.speed,
        timestamp: snap.timestamp,
      });
    },
    [emitEvent, isConnected, userId, role],
  );

  const handlePosition = useCallback(
    (snap: LocationSnapshot) => {
      const now             = Date.now();
      const timeSinceLast   = now - lastEmitTime.current;
      const prev            = lastSnapshot.current;
      const distanceMoved   = prev
        ? haversineMetres(prev.latitude, prev.longitude, snap.latitude, snap.longitude)
        : Infinity;
      const movedEnough  = distanceMoved >= minDistanceMetres;
      const heartbeatDue = timeSinceLast >= maxIntervalMs;

      if (!prev || movedEnough || heartbeatDue) {
        emitOverSocket(snap);
        postLocation(snap);       // also POST to /api/location/update → Supabase
        lastEmitTime.current  = now;
        lastSnapshot.current  = snap;
      }
    },
    [minDistanceMetres, maxIntervalMs, emitOverSocket, postLocation],
  );

  useEffect(() => {
    if (!enabled || !userId || typeof window === 'undefined' || !('geolocation' in navigator)) {
      return;
    }

    setIsTracking(true);
    setError(null);

    // Start GPS watchPosition
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        handlePosition({
          latitude:  position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy:  position.coords.accuracy ?? 0,
          heading:   position.coords.heading,
          speed:     position.coords.speed,
          timestamp: position.timestamp,
        });
      },
      (err) => {
        setError(err.message);
        if (err.code !== 1 && 'serviceWorker' in navigator && 'SyncManager' in window) {
          navigator.serviceWorker.ready
            .then(reg => (reg as any).sync?.register('location-sync'))
            .catch(() => {});
        }
      },
      GEO_OPTIONS,
    );

    // Show persistent notification (keeps Chrome Android SW alive in background)
    showGpsNotification();

    // Register PeriodicSync (Chrome Android installed PWA)
    if ('serviceWorker' in navigator && 'PeriodicSyncManager' in window) {
      navigator.serviceWorker.ready.then(async (reg) => {
        try {
          await (reg as any).periodicSync?.register('location-sync', { minInterval: 15_000 });
        } catch { /* non-fatal — requires installation + permission */ }
      });
    }

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      clearGpsNotification();
      setIsTracking(false);
    };
  }, [enabled, userId, role, handlePosition]);

  return { isTracking, error };
}
