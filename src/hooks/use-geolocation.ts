
'use client';

import { useState, useEffect } from 'react';

interface Location {
  latitude: number;
  longitude: number;
}

interface GeolocationState {
  location: Location | null;
  error: string | null;
}

export function useGeolocation(): GeolocationState {
  const [state, setState] = useState<GeolocationState>({
    location: null,
    error: null,
  });

  useEffect(() => {
    // This code now runs only on the client, inside useEffect.
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
        const onSuccess = (position: GeolocationPosition) => {
            setState({
                location: {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
                },
                error: null,
            });
        };

        const onError = (error: GeolocationPositionError) => {
            setState(prevState => ({
                ...prevState,
                error: error.message,
            }));
        };

        navigator.geolocation.getCurrentPosition(onSuccess, onError);
    } else {
        setState(prevState => ({
            ...prevState,
            error: 'Geolocation is not supported by your browser.',
        }));
    }
  }, []);

  return state;
}
