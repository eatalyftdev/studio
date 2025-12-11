'use client';

import React, { useMemo } from 'react';
import { GoogleMap, useLoadScript, MarkerF, InfoWindowF } from '@react-google-maps/api';
import { useCollection, useFirestore } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import { useMemoFirebase } from '@/firebase/provider';
import { VerifiedBadge } from '../ui/verified-badge';

const mapContainerStyle = {
  width: '100%',
  height: '100%',
  borderRadius: '0.5rem',
};

const center = {
  lat: 4.04827, // Centered around Douala, Cameroon
  lng: 9.70428,
};

const mapOptions = {
  disableDefaultUI: true,
  zoomControl: true,
};

// Mock data - replace with your actual Firestore query
const mockDrivers = [
    { id: '1', firstName: 'John', lastName: 'Doe', isVerified: true, currentLocation: { latitude: 4.05, longitude: 9.71 } },
    { id: '2', firstName: 'Jane', lastName: 'Smith', isVerified: false, currentLocation: { latitude: 4.06, longitude: 9.72 } },
    { id: '3', firstName: 'Sam', lastName: 'Green', isVerified: true, currentLocation: { latitude: 4.04, longitude: 9.70 } },
];


export default function DriverMap() {
  const firestore = useFirestore();
  const [selectedDriver, setSelectedDriver] = React.useState<any | null>(null);

  const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: googleMapsApiKey || '',
  });

  // In a real application, you would fetch drivers from Firestore like this:
  /*
  const driversQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'drivers'), where('status', '==', 'online'));
  }, [firestore]);

  const { data: drivers, isLoading } = useCollection(driversQuery);
  */

  // For now, we use mock data.
  const drivers = mockDrivers;
  const isLoading = false;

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
      <div className="flex items-center justify-center h-full text-muted-foreground">
        Google Maps API key is missing. Please add it to your environment variables.
      </div>
    );
  }

  return (
      <GoogleMap
        mapContainerStyle={mapContainerStyle}
        center={center}
        zoom={13}
        options={mapOptions}
      >
        {drivers?.map(driver => (
          driver.currentLocation && (
            <MarkerF
              key={driver.id}
              position={{ lat: driver.currentLocation.latitude, lng: driver.currentLocation.longitude }}
              onClick={() => setSelectedDriver(driver)}
              icon={{
                url: '/car-icon.svg', // A simple car icon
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
              <p className="text-sm text-muted-foreground">{selectedDriver.vehicleType || 'Standard Car'}</p>
            </div>
          </InfoWindowF>
        )}
      </GoogleMap>
  );
}
