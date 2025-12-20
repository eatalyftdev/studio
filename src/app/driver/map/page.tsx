'use client';

import React, { useMemo, useState, useEffect, useRef } from 'react';
import { GoogleMap, useLoadScript, MarkerF, DirectionsRenderer } from '@react-google-maps/api';
import { Button } from '@/components/ui/button';
import LoadingSpinner from '@/components/loading-spinner';
import {
    Settings,
    Search,
    DollarSign,
    Satellite,
    Layers,
    Plus,
    Minus,
    LocateFixed,
    TrafficCone,
    Flame,
    Car,
    Clock,
    X,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { doc, collection, query, where, limit } from 'firebase/firestore';
import { useGeolocation } from '@/hooks/use-geolocation';

const mapContainerStyle = {
  width: '100%',
  height: '100%',
};

const darkMapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#242f3e' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#242f3e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#746855' }] },
  {
    featureType: 'administrative.locality',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#d59563' }],
  },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#d59563' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#263c3f' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#6b9a76' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#38414e' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#212a37' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#9ca5b3' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#746855' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#1f2835' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#f3d19c' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#2f3948' }] },
  { featureType: 'transit.station', elementType: 'labels.text.fill', stylers: [{ color: '#d59563' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#17263c' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#515c6d' }] },
  { featureType: 'water', elementType: 'labels.text.stroke', stylers: [{ color: '#17263c' }] },
];


const mapOptions = {
  disableDefaultUI: true,
  zoomControl: false,
  styles: darkMapStyle,
};

const libraries: ('places')[] = ['places'];
const defaultCenter = { lat: 4.04827, lng: 9.70428 };

// Simplified types for this component
type Driver = {
    id: string;
    firstName: string;
    status: 'online' | 'offline';
    photoURL?: string;
};

type Wallet = {
    balance: number;
};

type RideRequest = {
    id: string;
    pickupLocation: string;
    dropoffLocation: string;
    fare: number;
}

function DriverMapPageContent() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { location: driverLocation } = useGeolocation();
    const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);

    const driverRef = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return doc(firestore, 'drivers', user.uid);
    }, [firestore, user]);

    const walletRef = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return doc(firestore, 'wallets', user.uid);
    }, [firestore, user]);

    // This is a placeholder for a real ride request query
    const rideRequestQuery = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return query(
            collection(firestore, 'rides'), 
            where('driverId', '==', user.uid), 
            where('status', '==', 'requested'), 
            limit(1)
        );
    }, [firestore, user]);

    const { data: driver, isLoading: isDriverLoading } = useDoc<Driver>(driverRef);
    const { data: wallet, isLoading: isWalletLoading } = useDoc<Wallet>(walletRef);
    const { data: rideRequests, isLoading: isRideRequestLoading } = useDoc<RideRequest>(rideRequestQuery as any);
    const incomingRide = rideRequests?.[0];

    useEffect(() => {
        if (incomingRide && driverLocation) {
            const directionsService = new window.google.maps.DirectionsService();
            directionsService.route({
                origin: { lat: driverLocation.latitude, lng: driverLocation.longitude },
                destination: incomingRide.pickupLocation,
                travelMode: window.google.maps.TravelMode.DRIVING,
            }, (result, status) => {
                if (status === 'OK' && result) {
                    setDirectionsResponse(result);
                }
            });
        } else {
            setDirectionsResponse(null);
        }
    }, [incomingRide, driverLocation]);

    const driverPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');

    const center = useMemo(() => driverLocation ? { lat: driverLocation.latitude, lng: driverLocation.longitude } : defaultCenter, [driverLocation]);

    if (isUserLoading || isDriverLoading || isWalletLoading) {
        return <LoadingSpinner />;
    }

    return (
        <div className="relative h-screen w-full flex flex-col justify-between overflow-hidden">
            <div className="absolute inset-0 z-0 bg-[#121212]">
                <GoogleMap
                    mapContainerStyle={mapContainerStyle}
                    center={center}
                    zoom={15}
                    options={mapOptions}
                >
                    {driverLocation && (
                         <MarkerF 
                            position={{ lat: driverLocation.latitude, lng: driverLocation.longitude }}
                            icon={{
                                url: '/car-icon.svg',
                                scaledSize: new window.google.maps.Size(40, 40),
                                anchor: new window.google.maps.Point(20, 20),
                            }}
                         />
                    )}
                    {directionsResponse && (
                        <DirectionsRenderer 
                            directions={directionsResponse} 
                            options={{
                                suppressMarkers: true,
                                polylineOptions: { strokeColor: '#f20d0d', strokeWeight: 5, strokeOpacity: 0.8 }
                            }}
                        />
                    )}
                </GoogleMap>
            </div>
            
            <div className="relative z-30 flex flex-col w-full pt-12 px-4 pointer-events-none">
                <div className="flex items-center justify-between pointer-events-auto mb-4">
                    <div className="flex items-center gap-3 bg-card-dark/80 backdrop-blur-md p-1.5 pr-4 rounded-full border border-card-border/50 shadow-lg">
                        <Avatar className="h-10 w-10 border-2 border-primary">
                             <AvatarImage src={driver?.photoURL || user?.photoURL || ''} alt="Driver" />
                            <AvatarFallback>{driver?.firstName?.[0]}</AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                            <span className="text-xs text-text-muted font-medium">Driver</span>
                            <span className="text-sm font-bold leading-none">{driver?.firstName || 'Driver'}</span>
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <Button variant="ghost" size="icon" className="bg-card-dark/80 backdrop-blur-md border border-card-border/50 shadow-lg text-white rounded-full">
                            <Search className="h-5 w-5"/>
                        </Button>
                         <Button variant="ghost" size="icon" className="bg-card-dark/80 backdrop-blur-md border border-card-border/50 shadow-lg text-white rounded-full">
                            <Settings className="h-5 w-5"/>
                        </Button>
                    </div>
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pointer-events-auto pb-2">
                    <div className="flex h-9 shrink-0 items-center gap-x-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 backdrop-blur-sm">
                        <div className="size-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)] animate-pulse"></div>
                        <span className="text-emerald-500 text-xs font-bold uppercase tracking-wider">{driver?.status || 'Offline'}</span>
                    </div>
                    <div className="flex h-9 shrink-0 items-center gap-x-2 rounded-full bg-card-dark/90 border border-card-border/50 px-3 backdrop-blur-sm">
                        <DollarSign className="h-4 w-4 text-primary"/>
                        <span className="text-white text-sm font-bold">₣{wallet?.balance?.toFixed(2) || '0.00'}</span>
                    </div>
                    <div className="flex h-9 shrink-0 items-center gap-x-2 rounded-full bg-card-dark/90 border border-card-border/50 px-3 backdrop-blur-sm">
                        <Satellite className="h-4 w-4 text-gray-400" />
                        <span className="text-gray-300 text-xs font-medium">GPS Strong</span>
                    </div>
                </div>
            </div>

            <div className="absolute right-4 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-3 pointer-events-auto">
                 <Button variant="secondary" size="icon" className="w-12 h-12 rounded-full bg-card-dark/80 backdrop-blur-md text-white shadow-lg flex items-center justify-center hover:bg-surface-dark/80 transition-colors border border-card-border/50">
                    <LocateFixed />
                </Button>
            </div>
            
            {incomingRide && (
                <div className="relative z-40 bg-card-dark rounded-t-3xl shadow-[0_-8px_30px_rgba(0,0,0,0.6)] border-t border-card-border w-full">
                    <div className="w-full flex justify-center pt-3 pb-1">
                        <div className="h-1.5 w-12 rounded-full bg-card-border"></div>
                    </div>
                    <div className="p-5 pt-2">
                        <div className="flex items-start justify-between mb-4">
                            <div className="flex items-center gap-3">
                                <div className="size-12 rounded-full bg-primary/20 flex items-center justify-center text-primary border border-primary/30">
                                    <Car className="h-6 w-6"/>
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-white leading-tight">New Ride Request</h3>
                                    <div className="flex items-center gap-1 text-text-muted">
                                        <Clock className="h-4 w-4"/>
                                        <span className="text-xs font-medium uppercase tracking-wide">2 min away</span>
                                    </div>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-2xl font-bold text-white">₣{incomingRide.fare.toFixed(2)}</p>
                                <p className="text-xs text-text-muted">Est. earning</p>
                            </div>
                        </div>
                        <div className="relative pl-2 mb-6 space-y-6">
                            <div className="absolute left-[15px] top-3 bottom-4 w-0.5 bg-gradient-to-b from-primary via-card-border to-card-dark"></div>
                            <div className="relative flex items-center gap-4">
                                <div className="relative z-10 size-3 rounded-full bg-primary ring-4 ring-card-dark"></div>
                                <div className="flex-1">
                                    <p className="text-xs text-text-muted font-medium uppercase">Pick Up</p>
                                    <p className="text-sm text-white font-medium">{incomingRide.pickupLocation}</p>
                                </div>
                            </div>
                            <div className="relative flex items-center gap-4">
                                <div className="relative z-10 size-3 rounded-none rotate-45 bg-white ring-4 ring-card-dark"></div>
                                <div className="flex-1">
                                    <p className="text-xs text-text-muted font-medium uppercase">Drop Off</p>
                                    <p className="text-sm text-white font-medium">{incomingRide.dropoffLocation}</p>
                                </div>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <Button variant="destructive" className="flex-1 h-14 rounded-xl bg-destructive/20 text-destructive font-bold text-lg hover:bg-destructive/30 transition flex items-center justify-center gap-2">
                                <X className="h-6 w-6"/> Decline
                            </Button>
                            <Button className="flex-[2] h-14 rounded-xl bg-primary text-white font-bold text-lg shadow-neon hover:bg-red-600 transition flex items-center justify-center gap-2 relative overflow-hidden group">
                                <span>Accept Ride</span>
                                <span className="flex items-center justify-center bg-white/20 rounded px-1.5 py-0.5 text-xs font-medium">15s</span>
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function DriverMapPage() {
    const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
    const { isLoaded, loadError } = useLoadScript({
        googleMapsApiKey,
        libraries,
    });

    if (loadError) return <div className="text-center p-4">Error loading map</div>;
    if (!isLoaded) return <LoadingSpinner />;

    return <DriverMapPageContent />;
}
