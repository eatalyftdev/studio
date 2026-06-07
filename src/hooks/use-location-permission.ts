'use client';

/**
 * @fileOverview useLocationPermission
 *
 * Detects the browser geolocation permission state and provides helpers to
 * request it. Also detects whether the PWA is installed (standalone mode),
 * which unlocks background location on Android Chrome.
 *
 * States:
 *  'unknown'  — Permissions API not available or not yet queried.
 *  'prompt'   — Permission not yet granted; browser will show the prompt.
 *  'granted'  — Permission granted (foreground; may be background on Android).
 *  'denied'   — Permission permanently denied; must be reset in browser settings.
 */

import { useState, useEffect, useCallback } from 'react';

export type GeolocationPermission = 'unknown' | 'prompt' | 'granted' | 'denied';

export interface LocationPermissionState {
  /** Current permission state */
  permission: GeolocationPermission;
  /** Whether the PWA is running in standalone (installed) mode */
  isStandalone: boolean;
  /** Whether we are on Android Chrome (best background location support) */
  isAndroidChrome: boolean;
  /** Whether we are on iOS (no background location for PWA) */
  isIOS: boolean;
  /** Trigger a permission request by running getCurrentPosition */
  requestPermission: () => Promise<GeolocationPermission>;
  /** true while permission is being requested */
  isRequesting: boolean;
  /** Human-readable guidance string for the current state */
  guidance: string;
}

function detectPlatform() {
  if (typeof window === 'undefined') return { isStandalone: false, isAndroidChrome: false, isIOS: false };
  const ua = navigator.userAgent.toLowerCase();
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as any).standalone === true;
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroidChrome = /android/.test(ua) && /chrome/.test(ua);
  return { isStandalone, isAndroidChrome, isIOS };
}

function buildGuidance(
  permission: GeolocationPermission,
  isStandalone: boolean,
  isAndroidChrome: boolean,
  isIOS: boolean,
): string {
  if (permission === 'denied') {
    return 'Location access is blocked. Open your browser settings, find this site under "Site permissions → Location", and set it to "Allow".';
  }
  if (permission === 'granted') {
    if (isIOS) {
      return 'Location is active. Note: iOS does not support background GPS for web apps — use the native EataLyft app for uninterrupted tracking.';
    }
    if (isAndroidChrome && !isStandalone) {
      return 'For background GPS: tap the share icon → "Add to Home Screen" to install the app, then set location to "Allow all the time" in Android settings.';
    }
    if (isAndroidChrome && isStandalone) {
      return 'Location is active. For background tracking: open Android Settings → Apps → EataLyft → Permissions → Location → "Allow all the time".';
    }
    return 'Location is active. Keep this tab open for continuous GPS updates.';
  }
  if (permission === 'prompt') {
    return 'Tap "Grant Location" to enable GPS tracking. For background tracking on Android, also set location to "Allow all the time" in your device settings.';
  }
  return 'Checking location permission…';
}

export function useLocationPermission(): LocationPermissionState {
  const [permission, setPermission]     = useState<GeolocationPermission>('unknown');
  const [isRequesting, setIsRequesting] = useState(false);
  const { isStandalone, isAndroidChrome, isIOS } = detectPlatform();

  // Query the Permissions API on mount
  useEffect(() => {
    if (typeof window === 'undefined' || !('permissions' in navigator)) return;

    navigator.permissions.query({ name: 'geolocation' }).then((status) => {
      setPermission(status.state as GeolocationPermission);
      status.onchange = () => setPermission(status.state as GeolocationPermission);
    }).catch(() => setPermission('unknown'));
  }, []);

  const requestPermission = useCallback((): Promise<GeolocationPermission> => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('geolocation' in navigator)) {
        resolve('unknown');
        return;
      }
      setIsRequesting(true);
      navigator.geolocation.getCurrentPosition(
        () => {
          setPermission('granted');
          setIsRequesting(false);
          resolve('granted');
        },
        (err) => {
          const next: GeolocationPermission = err.code === 1 ? 'denied' : 'prompt';
          setPermission(next);
          setIsRequesting(false);
          resolve(next);
        },
        { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
      );
    });
  }, []);

  return {
    permission,
    isStandalone,
    isAndroidChrome,
    isIOS,
    requestPermission,
    isRequesting,
    guidance: buildGuidance(permission, isStandalone, isAndroidChrome, isIOS),
  };
}
