'use client';

import { useState, useEffect } from 'react';

interface Location {
  latitude: number;
  longitude: number;
  accuracy?: number;
  heading?: number | null;
  speed?: number | null;
}

interface GeolocationState {
  location: Location | null;
  error: string | null;
  isWatching: boolean;
}

const GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 15000,
  maximumAge: 5000,
};

/**
 * useGeolocation — Continuously watches the device position via watchPosition.
 * Falls back gracefully when geolocation is unavailable.
 * Cleans up the watcher on unmount.
 */
export function useGeolocation(): GeolocationState {
  const [state, setState] = useState<GeolocationState>({
    location: null,
    error: null,
    isWatching: false,
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setState({ location: null, error: 'Geolocation is not supported by your browser.', isWatching: false });
      return;
    }

    setState(prev => ({ ...prev, isWatching: true }));

    const onSuccess = (position: GeolocationPosition) => {
      setState({
        location: {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          heading: position.coords.heading,
          speed: position.coords.speed,
        },
        error: null,
        isWatching: true,
      });
    };

    const onError = (error: GeolocationPositionError) => {
      setState(prev => ({ ...prev, error: error.message, isWatching: false }));
    };

    const watchId = navigator.geolocation.watchPosition(onSuccess, onError, GEO_OPTIONS);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      setState(prev => ({ ...prev, isWatching: false }));
    };
  }, []);

  return state;
}
