'use client';

/**
 * @fileOverview Universal Geospatial Authority Node.
 * Visualizes the real-time location and connectivity of the entire fleet.
 * Synchronizes Firestore telemetry with RTDB presence socket states.
 */

import React, { useMemo } from 'react';
import { GoogleMap, InfoWindowF } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { useGeolocation } from '@/hooks/use-geolocation';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import { formatDistanceToNow } from 'date-fns';
import { ShieldAlert, Car, Truck, ShieldCheck, Activity, Navigation as NavigationIcon } from 'lucide-react';
import LoadingSpinner from '../loading-spinner';
import { useRtdbPresence } from '@/hooks/use-rtdb-presence';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { cn } from '@/lib/utils';

const mapContainerStyle = {
  width: '100%',
  height: '100%',
  borderRadius: '0rem',
};

const defaultCenter = {
  lat: 4.04827,
  lng: 9.70428,
};

const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
];


type Partner = {
    id: string;
    firstName: string;
    lastName: string;
    role: 'driver' | 'agent';
    isVerified: boolean;
    isOnline: boolean;
    availability: string;
    vehicleDetails?: { type?: string; model?: string };
    location?: { latitude: number; longitude: number };
    currentLocation?: { latitude: number; longitude: number }; // Adaptive field
    lastSeen?: any;
    photoUrl?: string;
};

export default function DriverMap() {
  const firestore = useFirestore();
  const presence = useRtdbPresence();
  const [selectedPartner, setSelectedPartner] = React.useState<Partner | null>(null);
  const { location: adminLocation } = useGeolocation();

  const isDark = typeof window !== 'undefined' && document.documentElement.classList.contains('dark');

  const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const isKeyValid = googleMapsApiKey && googleMapsApiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';

  const { isLoaded, loadError } = useGoogleMaps();

  const driversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers'), where('isOnline', '==', true)) : null, [firestore]);
  const agentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents'), where('isOnline', '==', true)) : null, [firestore]);

  const { data: drivers, isLoading: driversLoading } = useCollection<Partner>(driversQuery);
  const { data: agents, isLoading: agentsLoading } = useCollection<Partner>(agentsQuery);

  const activeFleet = useMemo(() => {
      const all: Partner[] = [
          ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const })) || []),
          ...(agents?.filter(a => a.id !== '_init').map(a => ({ ...a, role: 'agent' as const })) || [])
      ];
      
      return all.filter(p => {
          const rtdbState = presence[p.role]?.[p.id]?.state;
          const lat = p.location?.latitude || p.currentLocation?.latitude;
          // Show all drivers who are online (either RTDB presence or Firestore isOnline flag) with a location
          return (rtdbState === 'online' || p.isOnline) && lat;
      });
  }, [drivers, agents, presence]);

  const mapCenter = adminLocation ? { lat: adminLocation.latitude, lng: adminLocation.longitude } : defaultCenter;

  const mapOptions = useMemo(() => ({
    disableDefaultUI: true,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID',
    zoomControl: true,
    styles: isDark ? darkMapStyle : [],
  }), [isDark]);

  if (!isKeyValid) {
      return (
          <div className="flex flex-col items-center justify-center h-full bg-secondary/5 p-8 text-center gap-4">
              <ShieldAlert className="size-12 text-primary opacity-20" />
              <div className="space-y-1">
                  <p className="text-xs font-black uppercase tracking-tighter text-foreground">Grid Visualization Offline</p>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest max-w-[200px] leading-relaxed">
                      Initialize your Google Maps API manifest to activate real-time fleet synchronization.
                  </p>
              </div>
              <Button variant="outline" size="sm" className="h-9 px-6 rounded-xl font-black text-[9px] uppercase tracking-widest" onClick={() => window.location.reload()}>
                  Sync Cluster
              </Button>
          </div>
      );
  }

  if (loadError) return <div className="flex items-center justify-center h-full bg-destructive/10 text-destructive p-8 font-black uppercase text-xs">Protocol Error: Map Load Failure</div>;
  if (!isLoaded || driversLoading || agentsLoading) return <div className="flex items-center justify-center h-full bg-secondary/5"><LoadingSpinner /></div>;

  return (
      <GoogleMap
        mapContainerStyle={mapContainerStyle}
        center={mapCenter}
        zoom={13}
        options={mapOptions}
      >
        {adminLocation && (
             <AdvancedMarker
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
                title="HQ Authority Node"
             />
        )}

        {activeFleet.map(partner => {
            const lat = partner.location?.latitude || partner.currentLocation?.latitude;
            const lng = partner.location?.longitude || partner.currentLocation?.longitude;
            if (!lat || !lng) return null;

            const isAvailable = partner.availability === 'available';
            const rtdbOnline = presence[partner.role]?.[partner.id]?.state === 'online';

            return (
                <AdvancedMarker
                  key={`${partner.role}-${partner.id}`}
                  position={{ lat, lng }}
                  onClick={() => setSelectedPartner(partner)}
                  icon={{
                    path: partner.role === 'driver'
                        ? 'M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z'
                        : 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z',
                    fillColor: isAvailable ? '#22c55e' : '#f97316',
                    fillOpacity: 1,
                    strokeWeight: 2,
                    strokeColor: '#ffffff',
                    scale: 1.3,
                    anchor: new window.google.maps.Point(12, 12),
                  }}
                  title={`${partner.firstName} ${partner.lastName} — ${isAvailable ? 'Available' : 'On Mission'}${!rtdbOnline ? ' (Firestore only)' : ''}`}
                />
            );
        })}

        {selectedPartner && (
          <InfoWindowF
            position={{ 
                lat: selectedPartner.location?.latitude || selectedPartner.currentLocation?.latitude || 0, 
                lng: selectedPartner.location?.longitude || selectedPartner.currentLocation?.longitude || 0 
            }}
            onCloseClick={() => setSelectedPartner(null)}
          >
            <div className="p-3 min-w-[220px] bg-background text-foreground animate-in fade-in zoom-in-95 duration-300">
              <div className="flex items-center gap-3 mb-3">
                 <Avatar className="size-10 border-2 border-primary/20 rounded-xl shadow-sm">
                    <AvatarImage src={selectedPartner.photoUrl} className="object-cover" />
                    <AvatarFallback className="font-black text-xs bg-secondary text-primary">{selectedPartner.firstName[0]}</AvatarFallback>
                 </Avatar>
                 <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-black text-sm uppercase tracking-tighter truncate">
                        {selectedPartner.firstName} {selectedPartner.lastName}
                        {selectedPartner.isVerified && <ShieldCheck size={12} className="text-primary fill-primary/10 shrink-0" />}
                    </div>
                    <Badge variant="secondary" className="text-[8px] h-4 uppercase font-black px-1.5 mt-0.5 border-none">
                        {selectedPartner.role === 'driver' ? 'Mobility Pilot' : 'Fleet Agent'}
                    </Badge>
                 </div>
              </div>
              
              <div className="space-y-2 pt-2 border-t border-border/50">
                <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    <span>Fleet Asset</span>
                    <span className="text-foreground truncate max-w-[100px]">{selectedPartner.vehicleDetails?.model || 'Standard'}</span>
                </div>
                <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    <span>Status</span>
                    <span className={cn("flex items-center gap-1 font-black px-2 py-0.5 rounded-full text-white text-[9px]", selectedPartner.availability === 'available' ? 'bg-green-500' : 'bg-orange-500')}>
                        <div className="size-1 rounded-full bg-white animate-pulse"></div>
                        {selectedPartner.availability === 'available' ? 'Available' : 'On Mission'}
                    </span>
                </div>
                <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    <span>Last Sync</span>
                    <span>{selectedPartner.lastSeen ? formatDistanceToNow(selectedPartner.lastSeen.toDate(), { addSuffix: false }) : 'Live'}</span>
                </div>
              </div>
            </div>
          </InfoWindowF>
        )}
      </GoogleMap>
  );
}
