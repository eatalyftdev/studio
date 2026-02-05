'use client';

import React, { useMemo } from 'react';
import { GoogleMap, useLoadScript, MarkerF, InfoWindowF } from '@react-google-maps/api';
import { VerifiedBadge } from '../ui/verified-badge';
import { useGeolocation } from '@/hooks/use-geolocation';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import { formatDistanceToNow } from 'date-fns';
import { Car, Bike, ShieldCheck, Activity } from 'lucide-react';
import LoadingSpinner from '../loading-spinner';
import { useRtdbPresence } from '@/hooks/use-rtdb-presence';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { Badge } from '../ui/badge';

const mapContainerStyle = {
  width: '100%',
  height: '100%',
  borderRadius: '0rem 0rem 0.75rem 0rem',
};

const defaultCenter = {
  lat: 4.04827, // Centered around Douala, Cameroon
  lng: 9.70428,
};

const darkMapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#242f3e' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#242f3e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#746855' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#d59563' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#d59563' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#263c3f' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#38414e' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#212a37' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#9ca5b3' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#2f3948' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#17263c' }] },
];

const mapOptions = {
  disableDefaultUI: true,
  zoomControl: true,
  styles: darkMapStyle,
  mapId: "eatalyft_admin_map"
};

const libraries: ('places')[] = ['places'];

type Partner = {
    id: string;
    firstName: string;
    lastName: string;
    role: 'driver' | 'agent';
    isVerified: boolean;
    isOnline: boolean;
    availability: string;
    vehicleDetails?: { type?: string; model?: string };
    currentLocation?: { latitude: number; longitude: number };
    lastSeen?: any;
    photoUrl?: string;
};

export default function DriverMap() {
  const firestore = useFirestore();
  const presence = useRtdbPresence();
  const [selectedPartner, setSelectedPartner] = React.useState<Partner | null>(null);
  const { location: adminLocation } = useGeolocation();

  const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: googleMapsApiKey || '',
    libraries,
    mapIds: ['eatalyft_admin_map']
  });

  // Real-time queries for both drivers and agents who are currently marked as online in Firestore
  const driversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers'), where('isOnline', '==', true)) : null, [firestore]);
  const agentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents'), where('isOnline', '==', true)) : null, [firestore]);

  const { data: drivers, isLoading: driversLoading } = useCollection<Partner>(driversQuery);
  const { data: agents, isLoading: agentsLoading } = useCollection<Partner>(agentsQuery);

  const partners = useMemo(() => {
      const all: Partner[] = [
          ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const })) || []),
          ...(agents?.filter(a => a.id !== '_init').map(a => ({ ...a, role: 'agent' as const })) || [])
      ];
      return all.filter(p => {
          // A partner is only visible on the map if:
          // 1. Their Firestore 'isOnline' toggle is true
          // 2. Their RTDB presence state is 'online' (actually connected)
          // 3. They have valid GPS coordinates
          const rtdbState = presence[p.role]?.[p.id]?.state;
          return p.isOnline === true && rtdbState === 'online' && p.currentLocation?.latitude;
      });
  }, [drivers, agents, presence]);

  const mapCenter = adminLocation ? { lat: adminLocation.latitude, lng: adminLocation.longitude } : defaultCenter;

  if (loadError) {
    return <div className="flex items-center justify-center h-full text-destructive-foreground bg-destructive p-4">Map initialization failure. Check credentials.</div>;
  }

  if (!isLoaded || driversLoading || agentsLoading) {
    return <div className="flex items-center justify-center h-full bg-secondary/5"><LoadingSpinner /></div>;
  }
  
  if (!googleMapsApiKey) {
    return <div className="flex items-center justify-center h-full text-muted-foreground bg-card p-4 text-center">Google Maps API key missing.</div>;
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
                    path: "M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z",
                    fillColor: "#fff",
                    fillOpacity: 1,
                    strokeWeight: 2,
                    strokeColor: "#f20d0d",
                    scale: 1.5,
                    anchor: new window.google.maps.Point(12, 22),
                }}
                title="HQ Command"
             />
        )}

        {partners.map(partner => (
            <MarkerF
              key={`${partner.role}-${partner.id}`}
              position={{ lat: partner.currentLocation!.latitude, lng: partner.currentLocation!.longitude }}
              onClick={() => setSelectedPartner(partner)}
              icon={{
                url: partner.role === 'driver' ? '/car-icon.svg' : '/bike-icon.svg',
                scaledSize: new window.google.maps.Size(36, 36),
                anchor: new window.google.maps.Point(18, 18),
              }}
            />
        ))}

        {selectedPartner && selectedPartner.currentLocation && (
          <InfoWindowF
            position={{ lat: selectedPartner.currentLocation.latitude, lng: selectedPartner.currentLocation.longitude }}
            onCloseClick={() => setSelectedPartner(null)}
          >
            <div className="p-3 min-w-[200px] bg-background text-foreground">
              <div className="flex items-center gap-3 mb-2">
                 <Avatar className="size-10 border-2 border-primary/20">
                    <AvatarImage src={partner.photoUrl} />
                    <AvatarFallback className="font-black text-xs">{selectedPartner.firstName[0]}</AvatarFallback>
                 </Avatar>
                 <div>
                    <div className="flex items-center gap-1.5 font-black text-sm uppercase tracking-tighter">
                        {selectedPartner.firstName} {selectedPartner.lastName}
                        {selectedPartner.isVerified && <ShieldCheck className="size-3 text-primary fill-primary/10" />}
                    </div>
                    <Badge variant="secondary" className="text-[8px] h-4 uppercase font-black px-1 mt-0.5">
                        {selectedPartner.role === 'driver' ? 'Mobility Pilot' : 'Fleet Agent'}
                    </Badge>
                 </div>
              </div>
              
              <div className="space-y-2 pt-2 border-t border-border/50">
                <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    <span>Vehicle</span>
                    <span className="text-foreground">{selectedPartner.vehicleDetails?.model || 'Standard'}</span>
                </div>
                <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    <span>Status</span>
                    <span className={cn("flex items-center gap-1", selectedPartner.availability === 'available' ? 'text-green-500' : 'text-orange-500')}>
                        <Activity size={10} /> {selectedPartner.availability}
                    </span>
                </div>
                <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    <span>Last Ping</span>
                    <span>{selectedPartner.lastSeen ? formatDistanceToNow(selectedPartner.lastSeen.toDate(), { addSuffix: true }) : 'Live'}</span>
                </div>
              </div>
            </div>
          </InfoWindowF>
        )}
      </GoogleMap>
  );
}
