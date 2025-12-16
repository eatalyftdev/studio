
'use client';

import React, { useMemo } from 'react';
import { GoogleMap, useLoadScript, MarkerF, InfoWindowF } from '@react-google-maps/api';
import { useCollection, useFirestore } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import { useMemoFirebase } from '@/firebase/provider';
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

export default function DriverMap() {
  const firestore = useFirestore();
  const [selectedDriver, setSelectedDriver] = React.useState<Driver | null>(null);
  const { location: adminLocation } = useGeolocation();
  const { user: adminUser } = useAdmin();

  const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: googleMapsApiKey || '',
    libraries,
    mapIds: ['eatalyft_admin_map']
  });

  const driversQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'drivers'), where('status', '==', 'online'));
  }, [firestore]);

  const { data: drivers, isLoading } = useCollection<Driver>(driversQuery);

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
                    url: '/admin-location.svg', // A simple pulsing dot icon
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
