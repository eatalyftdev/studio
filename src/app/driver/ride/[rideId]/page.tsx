'use client';

/**
 * @fileOverview Redefined Lyft Pilot Active Mission Terminal.
 * Featuring the Horizon Premium design with real-time lifecycle tracking
 * and contextual mission commencement logic.
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    MessageSquare, 
    Phone, 
    CheckCircle2, 
    Navigation, 
    ShieldCheck, 
    MapPin, 
    Clock, 
    Share, 
    X,
    Star,
    Activity,
    Zap,
    ChevronRight,
    MessageCircle,
    ArrowRight,
    Loader2,
    Car,
    Plus,
    Minus,
    LocateFixed,
    Map as MapIcon,
    ShieldAlert
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useDriverActions } from '@/hooks/useDriverActions';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { GoogleMap, useLoadScript, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { format } from 'date-fns';

type Ride = {
    id: string;
    userId: string;
    driverId: string;
    pickupAddress: string;
    dropoffAddress: string;
    pickupCoords?: { latitude: number; longitude: number };
    dropoffCoords?: { latitude: number; longitude: number };
    status: string;
    chatId: string;
    fare: number;
    createdAt: any;
};

type Customer = {
    id: string;
    firstName: string;
    lastName: string;
    photoURL?: string;
    rating?: number;
    phoneNumber?: string;
};

const mapContainerStyle = { width: '100%', height: '100%' };
const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
];

const libraries: ('places')[] = ['places'];

function RideTrackingMap({ ride, driver, isDark, onRouteInfo }: { 
    ride: Ride, 
    driver: any, 
    isDark: boolean,
    onRouteInfo: (info: { distance: string, duration: string, durationValue: number }) => void 
}) {
    const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
    const mapRef = useRef<google.maps.Map | null>(null);

    const mapOptions = useMemo(() => ({
        disableDefaultUI: true,
        zoomControl: false,
        styles: isDark ? darkMapStyle : [],
    }), [isDark]);

    useEffect(() => {
        if (!window.google || !ride.pickupCoords || !ride.dropoffCoords) return;
        const svc = new google.maps.DirectionsService();
        svc.route({
            origin: { lat: ride.pickupCoords.latitude, lng: ride.pickupCoords.longitude },
            destination: { lat: ride.dropoffCoords.latitude, lng: ride.dropoffCoords.longitude },
            travelMode: google.maps.TravelMode.DRIVING,
        }, (res, stat) => {
            if (stat === 'OK' && res) {
                setDirections(res);
                const leg = res.routes[0].legs[0];
                onRouteInfo({
                    distance: leg.distance?.text || '',
                    duration: leg.duration?.text || '',
                    durationValue: leg.duration?.value || 0
                });
                if (mapRef.current) {
                    const bounds = new google.maps.LatLngBounds();
                    bounds.extend({ lat: ride.pickupCoords.latitude, lng: ride.pickupCoords.longitude });
                    bounds.extend({ lat: ride.dropoffCoords.latitude, lng: ride.dropoffCoords.longitude });
                    if (driver?.location) {
                        bounds.extend({ lat: driver.location.latitude, lng: driver.location.longitude });
                    }
                    mapRef.current.fitBounds(bounds, 100);
                }
            }
        });
    }, [ride.pickupCoords, ride.dropoffCoords, driver?.location, onRouteInfo]);

    return (
        <GoogleMap 
            onLoad={(m) => { mapRef.current = m; }}
            mapContainerStyle={mapContainerStyle} 
            center={ride.pickupCoords ? { lat: ride.pickupCoords.latitude, lng: ride.pickupCoords.longitude } : { lat: 4.04, lng: 9.7 }} 
            zoom={14} 
            options={mapOptions}
        >
            {directions && (
                <DirectionsRenderer 
                    directions={directions} 
                    options={{ 
                        suppressMarkers: true, 
                        polylineOptions: { strokeColor: '#f20d0d', strokeWeight: 6, strokeOpacity: 0.8 } 
                    }} 
                />
            )}
            {driver?.location && (
                <MarkerF 
                    position={{ lat: driver.location.latitude, lng: driver.location.longitude }} 
                    icon={{ 
                        url: '/car-icon.svg', 
                        scaledSize: new window.google.maps.Size(40, 40), 
                        anchor: new window.google.maps.Point(20, 20) 
                    }} 
                />
            )}
            {ride.pickupCoords && !driver?.location && (
                <MarkerF 
                    position={{ lat: ride.pickupCoords.latitude, lng: ride.pickupCoords.longitude }} 
                    icon={{ url: '/home-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }}
                />
            )}
            {ride.dropoffCoords && (
                <MarkerF 
                    position={{ lat: ride.dropoffCoords.latitude, lng: ride.dropoffCoords.longitude }} 
                    icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(40, 40), anchor: new window.google.maps.Point(20, 40) }} 
                />
            )}
        </GoogleMap>
    );
}

export default function DriverRidePage() {
    const router = useRouter();
    const params = useParams();
    const rideId = params.rideId as string;
    const firestore = useFirestore();
    const { toast } = useToast();
    const { markArrived, beginRide, finishRide, isActionLoading } = useDriverActions();

    const [ride, setRide] = useState<Ride | null>(null);
    const [customer, setCustomer] = useState<Customer | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isDark, setIsDark] = useState(false);
    const [driverData, setDriverData] = useState<any>(null);
    const [routeInfo, setRouteInfo] = useState({ distance: '', duration: '', durationValue: 0 });

    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';

    const { isLoaded, loadError } = useLoadScript({
        googleMapsApiKey: isKeyValid ? apiKey : '',
        libraries,
    });

    const handleRouteInfo = useCallback((info: { distance: string, duration: string, durationValue: number }) => {
        setRouteInfo(info);
    }, []);

    useEffect(() => {
        setIsDark(document.documentElement.classList.contains('dark'));
        const observer = new MutationObserver(() => {
            setIsDark(document.documentElement.classList.contains('dark'));
        });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!firestore || !rideId) return;

        const rideRef = doc(firestore, 'rides', rideId);
        const unsubscribe = onSnapshot(rideRef, async (snap) => {
            try {
                if (snap.exists()) {
                    const data = { id: snap.id, ...snap.data() } as Ride;
                    setRide(data);

                    if (data.status === 'completed' || data.status === 'cancelled') {
                        router.replace(`/driver/ride/${rideId}/complete`);
                        return;
                    }

                    // Fetch Driver Data for Map Tracking
                    if (data.driverId) {
                        const dSnap = await getDoc(doc(firestore, 'drivers', data.driverId));
                        if (dSnap.exists()) setDriverData(dSnap.data());
                    }

                    // Fetch Customer Data Node
                    if (data.userId) {
                        const uSnap = await getDoc(doc(firestore, 'users', data.userId));
                        if (uSnap.exists()) {
                            setCustomer({ id: uSnap.id, ...uSnap.data() } as Customer);
                        }
                    }
                    setIsLoading(false);
                } else {
                    router.replace('/driver/dashboard');
                }
            } catch (err) {
                console.error("Authority Node Sync Error:", err);
                setIsLoading(false);
            }
        });

        return () => unsubscribe();
    }, [firestore, rideId, router]);

    const handleArrival = async () => {
        if (!ride) return;
        const success = await markArrived(ride.id);
        if (success) toast({ title: "Pilot at Hub", description: "Informed passenger of your arrival." });
    };

    const handleStartMission = async () => {
        if (!ride) return;
        const success = await beginRide(ride.id);
        if (success) toast({ title: "Mission In Progress", description: "Route manifest updated to In-Transit." });
    };

    const handleCompleteMission = async () => {
        if (!ride) return;
        const success = await finishRide(ride.id, 5200, 18); // Simulated distance/duration
        if (success) {
            router.push(`/driver/ride/${ride.id}/complete`);
        }
    };

    if (!isKeyValid) {
        return (
            <div className="flex h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
                <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                    <ShieldAlert size={40} />
                </div>
                <div className="space-y-2">
                    <h2 className="text-2xl font-black uppercase tracking-tighter">Map Node Offline</h2>
                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                        A valid Google Maps API key is required to track this mission.
                    </p>
                </div>
                <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => window.location.reload()}>
                    Re-initialize Hub
                </Button>
            </div>
        );
    }

    if (isLoading || !isLoaded) return <LoadingSpinner />;
    if (!ride) return null;

    const isArriving = ride.status === 'matched' || ride.status === 'driver_arriving';
    const hasArrived = ride.status === 'driver_arriving';
    const isInProgress = ride.status === 'in_progress';

    return (
        <div className="bg-background dark:bg-background-dark text-foreground dark:text-white font-display antialiased min-h-screen flex flex-col overflow-hidden relative group/design-root">
            
            {/* Header Navigation */}
            <header className="sticky top-0 z-50 flex items-center justify-between px-6 py-4 bg-background/95 dark:bg-background-dark/95 border-b border-border dark:border-primary/20 backdrop-blur-md">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-lg bg-primary/10 text-primary h-10 w-10" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <h1 className="text-lg font-black tracking-tight text-foreground dark:text-white uppercase leading-none">
                            {isInProgress ? 'Mission En Route' : (hasArrived ? 'Waiting at Node' : 'Heading to Pickup')}
                        </h1>
                        <p className="text-[10px] text-primary font-bold tracking-[0.2em] uppercase mt-1">Pilot Command Hub</p>
                    </div>
                </div>
                <div className="text-right">
                    <div className="flex items-center justify-end gap-1 text-primary">
                        <Clock size={14} className="animate-pulse" />
                        <span className="text-lg font-black tracking-tighter">{routeInfo.duration || '--'}</span>
                    </div>
                    <p className="text-[9px] text-primary/60 font-black uppercase tracking-widest">AM-04 Core Sync</p>
                </div>
            </header>

            <main className="relative flex-1 flex flex-col overflow-hidden">
                {/* Interactive Map Section */}
                <div className="absolute inset-0 z-0">
                    <RideTrackingMap ride={ride} driver={driverData} isDark={isDark} onRouteInfo={handleRouteInfo} />
                    <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-background/90 dark:from-background-dark/90 via-transparent to-background dark:to-background-dark"></div>
                    
                    {/* Map UI Elements (Floating Zoom) */}
                    <div className="absolute right-4 top-4 flex flex-col gap-2 z-10 pointer-events-auto">
                        <button className="size-12 bg-background/85 dark:bg-card-dark/85 backdrop-blur-md rounded-xl flex items-center justify-center text-foreground dark:text-white border border-border dark:border-white/10 shadow-2xl active:scale-90 transition-transform">
                            <Plus size={24} />
                        </button>
                        <button className="size-12 bg-background/85 dark:bg-card-dark/85 backdrop-blur-md rounded-xl flex items-center justify-center text-foreground dark:text-white border border-border dark:border-white/10 shadow-2xl active:scale-90 transition-transform">
                            <Minus size={24} />
                        </button>
                        <button className="size-12 bg-primary rounded-xl flex items-center justify-center text-white shadow-neon mt-2 active:scale-90 transition-transform">
                            <LocateFixed size={24} />
                        </button>
                    </div>
                </div>

                {/* Content Overlay Area */}
                <div className="relative z-10 mt-auto px-4 pb-10 space-y-4">
                    
                    {/* Earnings HUD */}
                    <div className="flex justify-between items-end mb-2">
                        <div className="bg-background/85 dark:bg-background-dark/85 backdrop-blur-md rounded-2xl px-6 py-3 border-l-4 border-l-primary border border-border dark:border-white/5 shadow-2xl">
                            <p className="text-[9px] text-primary font-black uppercase tracking-[0.2em] mb-1 opacity-80">Verified Manifest Yield</p>
                            <p className="text-2xl font-black tracking-tighter text-foreground dark:text-white">₣ {(ride.fare || 0).toLocaleString()}</p>
                        </div>
                    </div>

                    {/* Main Passenger Card */}
                    <div className="bg-background/85 dark:bg-background-dark/85 backdrop-blur-md rounded-[2.5rem] p-8 shadow-2xl border border-border dark:border-white/5 space-y-8 animate-in slide-in-from-bottom-4 duration-700">
                        
                        {/* User Info Row */}
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-5">
                                <div className="relative">
                                    <Avatar className="size-20 rounded-2xl border-2 border-primary/30 p-0.5 shadow-xl">
                                        <AvatarImage src={customer?.photoURL} className="object-cover rounded-xl" />
                                        <AvatarFallback className="font-black bg-secondary text-primary text-xl uppercase rounded-xl">
                                            {customer?.firstName[0] || 'U'}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div className="absolute -bottom-1 -right-1 bg-primary text-white text-[8px] font-black px-2 py-0.5 rounded-lg uppercase tracking-widest shadow-lg border border-background dark:border-background-dark">
                                        Pro
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[9px] font-black text-primary uppercase tracking-[0.3em] opacity-60">Passenger</p>
                                    <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground dark:text-white leading-none">
                                        {customer?.firstName || 'Syncing...'} {customer?.lastName || ''}
                                    </h2>
                                    <div className="flex items-center gap-2 mt-2">
                                        <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[10px] font-black border border-amber-500/20 shadow-sm">
                                            <Star size={10} className="text-amber-500 fill-current" />
                                            <span className="text-[10px] font-black text-amber-500">{customer?.rating || '5.0'}</span>
                                        </div>
                                        <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Eatalyft Client Node</span>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="flex flex-col gap-2">
                                <Button asChild size="icon" className="size-12 rounded-2xl border border-primary/40 bg-primary/10 text-primary hover:bg-primary hover:text-white transition-all shadow-sm">
                                    <Link href={ride.chatId ? `/chat/${ride.chatId}` : '#'}>
                                        <MessageSquare size={20} />
                                    </Link>
                                </Button>
                                <Button size="icon" className="size-12 rounded-2xl border border-primary/40 bg-primary/10 text-primary hover:bg-primary hover:text-white transition-all shadow-sm" asChild>
                                    <a href={`tel:${customer?.phoneNumber || ''}`}>
                                        <Phone size={20} />
                                    </a>
                                </Button>
                            </div>
                        </div>

                        {/* Itinerary Details */}
                        <div className="space-y-4 bg-secondary/30 dark:bg-white/5 p-6 rounded-[2rem] border border-border dark:border-white/5 shadow-inner">
                            <div className="flex gap-6 relative pl-2">
                                <div className="absolute left-[11px] top-3 bottom-4 w-px border-l-2 border-dashed border-border dark:border-white/20"></div>
                                <div className="flex flex-col items-center pt-1.5 relative z-10">
                                    <div className="size-3 rounded-full bg-primary ring-4 ring-background dark:ring-background-dark shadow-neon"></div>
                                    <div className="flex-1"></div>
                                    <div className="size-3 rounded-none rotate-45 bg-foreground dark:bg-white ring-4 ring-background dark:ring-background-dark"></div>
                                </div>
                                <div className="flex-1 space-y-8">
                                    <div>
                                        <p className="text-[9px] text-muted-foreground dark:text-white/40 font-black uppercase tracking-[0.2em] mb-1">Pick Up Corridor</p>
                                        <p className="text-sm font-bold uppercase truncate pr-4 text-foreground dark:text-white">{ride.pickupAddress}</p>
                                    </div>
                                    <div>
                                        <p className="text-[9px] text-muted-foreground dark:text-white/40 font-black uppercase tracking-[0.2em] mb-1">Target Destination</p>
                                        <p className="text-sm font-bold uppercase truncate pr-4 text-foreground dark:text-white">{ride.dropoffAddress}</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="grid grid-cols-1 gap-3">
                            <Button className="w-full h-16 bg-primary hover:bg-red-600 text-white rounded-2xl font-black text-sm uppercase tracking-[0.2em] flex items-center justify-center gap-3 transition-all active:scale-[0.98] shadow-2xl shadow-primary/30 group overflow-hidden relative">
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                <Navigation size={20} className="relative z-10 group-hover:scale-110 transition-transform" />
                                <span className="relative z-10">Initialize Navigation</span>
                            </Button>

                            {isArriving && !hasArrived && (
                                <Button 
                                    onClick={handleArrival}
                                    disabled={isActionLoading}
                                    className="w-full h-14 bg-secondary/50 dark:bg-white/5 hover:bg-secondary dark:hover:bg-white/10 text-foreground dark:text-white/90 border border-border dark:border-white/10 rounded-2xl font-black text-xs uppercase tracking-widest transition-all active:scale-95 shadow-sm"
                                >
                                    {isActionLoading ? <Loader2 className="animate-spin mr-2" /> : null}
                                    Arrived at Pickup
                                </Button>
                            )}

                            {hasArrived && (
                                <Button 
                                    onClick={handleStartMission}
                                    disabled={isActionLoading}
                                    className="w-full h-16 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-sm uppercase tracking-[0.2em] flex items-center justify-center gap-3 transition-all active:scale-[0.98] shadow-2xl shadow-emerald-600/30 group"
                                >
                                    {isActionLoading ? <Loader2 className="animate-spin" /> : <ShieldCheck size={20} />}
                                    <span>Begin Mission</span>
                                </Button>
                            )}

                            {isInProgress && (
                                <Button 
                                    onClick={handleCompleteMission}
                                    disabled={isActionLoading}
                                    className="w-full h-16 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-sm uppercase tracking-[0.2em] flex items-center justify-center gap-3 transition-all active:scale-[0.98] shadow-2xl shadow-emerald-600/30 group"
                                >
                                    {isActionLoading ? <Loader2 className="animate-spin" /> : <CheckCircle2 size={20} />}
                                    <span>Finish Mission</span>
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
