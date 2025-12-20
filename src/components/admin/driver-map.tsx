'use client';

import React from 'react';
import { GoogleMap, useLoadScript, MarkerF, InfoWindowF } from '@react-google-maps/api';
import { VerifiedBadge } from '../ui/verified-badge';
import { useGeolocation } from '@/hooks/use-geolocation';
import { useAdmin } from '@/hooks/use-admin';

const mapContainerStyle = {
  width: '100%',
  height: '100%',
  borderRadius: '0.5rem',
};

const defaultCenter = {
  lat: 4.04827, // Centered around Douala, Cameroon
  lng: 9.70428,
};

const mapOptions = {
  disableDefaultUI: true,
  zoomControl: true,
  mapId: "eatalyft_admin_map"
};

const libraries: ('places')[] = ['places'];

type Driver = {
    id: string;
    firstName: string;
    lastName: string;
    isVerified: boolean;
    vehicleDetails: { type: string };
    currentLocation: { latitude: number; longitude: number };
};

// Data fetching is disabled.
export default function DriverMap() {
  const [selectedDriver, setSelectedDriver] = React.useState<Driver | null>(null);
  const { location: adminLocation } = useGeolocation();

  const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: googleMapsApiKey || '',
    libraries,
    mapIds: ['eatalyft_admin_map']
  });

  const drivers: Driver[] = []; // Using empty array
  const isLoading = false;

  const mapCenter = adminLocation ? { lat: adminLocation.latitude, lng: adminLocation.longitude } : defaultCenter;

  if (loadError) {
    return (
        <div className="flex items-center justify-center h-full text-destructive-foreground bg-destructive rounded-lg p-4">
            Error loading maps. Please check the API key and network connection.
        </div>
    );
  }

  if (!isLoaded || isLoading) {
    return <div className="flex items-center justify-center h-full">Loading map...</div>;
  }
  
  if (!googleMapsApiKey) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground bg-card rounded-lg p-4 text-center">
        Google Maps API key is missing. Please add `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` to your environment variables to view the live map.
      </div>
    );
  }

  // Only render the map if we have a valid center location (either from geolocation or the default)
  if (!mapCenter.lat || !mapCenter.lng) {
      return <div className="flex items-center justify-center h-full">Acquiring location...</div>;
  }

  return (
      <GoogleMap
        mapContainerStyle={mapContainerStyle}
        center={mapCenter}
        zoom={13}
        options={mapOptions}
      >
        {adminLocation && (
             <MarkerF
                position={{ lat: adminLocation.latitude, lng: adminLocation.longitude }}
                icon={{
                    url: '/admin-location.svg',
                    scaledSize: new window.google.maps.Size(30, 30)
                }}
                title="Your Location"
             />
        )}
        {drivers?.map(driver => (
          driver.currentLocation && (
            <MarkerF
              key={driver.id}
              position={{ lat: driver.currentLocation.latitude, lng: driver.currentLocation.longitude }}
              onClick={() => setSelectedDriver(driver)}
              icon={{
                url: '/car-icon.svg',
                scaledSize: new window.google.maps.Size(40, 40)
              }}
            />
          )
        ))}

        {selectedDriver && selectedDriver.currentLocation && (
          <InfoWindowF
            position={{ lat: selectedDriver.currentLocation.latitude + 0.0015, lng: selectedDriver.currentLocation.longitude }}
            onCloseClick={() => setSelectedDriver(null)}
          >
            <div className="p-1">
              <div className="flex items-center gap-2 font-bold">
                 <span>{selectedDriver.firstName} {selectedDriver.lastName}</span>
                 {selectedDriver.isVerified && <VerifiedBadge />}
              </div>
              <p className="text-sm text-muted-foreground capitalize">{selectedDriver.vehicleDetails?.type || 'Standard Car'}</p>
            </div>
          </InfoWindowF>
        )}
      </GoogleMap>
  );
}
