'use client';

import React, { useMemo, useState, useEffect, useRef } from 'react';
import { GoogleMap, InfoWindowF } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { Button } from '@/components/ui/button';
import LoadingSpinner from '@/components/loading-spinner';
import {
    Settings,
    Search,
    DollarSign,
    Satellite,
    ArrowLeft,
    Plus,
    Minus,
    LocateFixed,
    Car,
    Clock,
    X,
    ShieldCheck,
    Navigation,
    Activity,
    ArrowRight,
    Map as MapIcon,
    Layers,
    TrafficCone,
    Loader2,
    User,
    ShieldAlert
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { doc, collection, query, where, limit, onSnapshot, getDoc, serverTimestamp, updateDoc, orderBy } from 'firebase/firestore';
import { useGeolocation } from '@/hooks/use-geolocation';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { playNotificationSound } from '@/lib/sound';
import { useDriverActions } from '@/hooks/use-driver-actions';

const mapContainerStyle = {
  width: '100%',
  height: '100%',
  borderRadius: '0rem',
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
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#38414e' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#212a37' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#9ca5b3' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#17263c' }] },
];

const defaultCenter = { lat: 4.04827, lng: 9.70428 };

type DriverProfile = {
  id: string;
  firstName: string;
  lastName: string;
  isOnline: boolean;
  availability: 'available' | 'busy' | 'offline';
  photoUrl?: string;
};

type WalletData = {
    balance: number;
};

type RideRequestNode = {
    id: string;
    rideId: string;
    status: 'pending' | 'accepted' | 'expired';
};

type RideManifest = {
    id: string;
    pickupAddress: string;
    dropoffAddress: string;
    fare: number;
    userName?: string;
};

function DriverGridMapContent() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const { location: driverLocation } = useGeolocation();
    const { acceptRide, isActionLoading } = useDriverActions();

    const [activeRequestNode, setActiveRequestNode] = useState<RideRequestNode | null>(null);
    const [rideManifest, setRideManifest] = useState<RideManifest | null>(null);
    const [zoom, setZoom] = useState(15);
    const [isDark, setIsDark] = useState(false);
    const mapRef = useRef<google.maps.Map | null>(null);

    useEffect(() => {
        setIsDark(document.documentElement.classList.contains('dark'));
        const observer = new MutationObserver(() => {
            setIsDark(document.documentElement.classList.contains('dark'));
        });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        return () => observer.disconnect();
    }, []);

    const driverRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'drivers', user.uid) : null, [firestore, user]);
    const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);

    const { data: driver, isLoading: isDriverLoading } = useDoc<DriverProfile>(driverRef);
    const { data: wallet, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);

    useEffect(() => {
        if (driver?.isOnline && driverLocation && driverRef) {
            updateDoc(driverRef, {
                location: {
                    latitude: driverLocation.latitude,
                    longitude: driverLocation.longitude
                },
                lastSeen: serverTimestamp()
            }).catch(console.error);
        }
    }, [driver?.isOnline, driverLocation, driverRef]);

    useEffect(() => {
        if (!firestore || !user || !driver?.isOnline || driver?.availability !== 'available') {
            setActiveRequestNode(null);
            setRideManifest(null);
            return;
        }

        const q = query(
            collection(firestore, 'driver_requests'),
            where('driverId', '==', user.uid),
            where('status', '==', 'pending'),
            orderBy('createdAt', 'desc'),
            limit(1)
        );

        const unsubscribe = onSnapshot(q, async (snapshot) => {
            if (!snapshot.empty) {
                const reqData = { ...(snapshot.docs[0].data() as Omit<RideRequestNode, 'id'>), id: snapshot.docs[0].id };
                setActiveRequestNode(reqData);
                
                try {
                    const rSnap = await getDoc(doc(firestore, 'rides', reqData.rideId));
                    if (rSnap.exists()) {
                        const rideData = rSnap.data();
                        let userName = 'Horizon User';
                        
                        if (rideData?.userId) {
                            const uSnap = await getDoc(doc(firestore, 'users', rideData.userId));
                            if (uSnap.exists()) {
                                const uData = uSnap.data();
                                userName = `${uData.firstName} ${uData.lastName?.[0] || ''}`.trim();
                            }
                        }

                        setRideManifest({ 
                            id: rSnap.id, 
                            pickupAddress: rideData?.pickupAddress,
                            dropoffAddress: rideData?.dropoffAddress,
                            fare: rideData?.fare,
                            userName
                        } as RideManifest);
                        playNotificationSound();
                    }
                } catch (err) {
                    console.error("Authority node failure", err);
                }
            } else {
                setActiveRequestNode(null);
                setRideManifest(null);
            }
        });

        return () => unsubscribe();
    }, [firestore, user, driver?.isOnline, driver?.availability]);

    const handleAcceptMission = async () => {
        if (!activeRequestNode) return;
        const success = await acceptRide(activeRequestNode.rideId);
        if (success) {
            router.push(`/driver/ride/${activeRequestNode.rideId}`);
        }
    };

    const mapOptions = useMemo(() => ({
        disableDefaultUI: true,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID',
        zoomControl: false,
        styles: isDark ? darkMapStyle : [],
    }), [isDark]);

    const center = useMemo(() => driverLocation ? { lat: driverLocation.latitude, lng: driverLocation.longitude } : defaultCenter, [driverLocation]);

    if (isUserLoading || isDriverLoading || isWalletLoading) return <LoadingSpinner />;

    return (
        <div className={cn("relative h-screen w-full flex flex-col justify-between overflow-hidden font-display", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            {/* GOOGLE MAP LAYER */}
            <div className="absolute inset-0 z-0">
                <GoogleMap
                    onLoad={(m) => { mapRef.current = m; }}
                    mapContainerStyle={mapContainerStyle}
                    center={center}
                    zoom={zoom}
                    options={mapOptions}
                >
                    {driverLocation && (
                         <AdvancedMarker 
                            position={{ lat: driverLocation.latitude, lng: driverLocation.longitude }}
                            icon={{
                                url: '/car-icon.svg',
                                scaledSize: new window.google.maps.Size(40, 40),
                                anchor: new window.google.maps.Point(20, 20),
                            }}
                         />
                    )}
                </GoogleMap>
            </div>
            
            {/* FLOATING HEADER INTERFACE */}
            <div className="relative z-30 flex flex-col w-full pt-12 px-4 pointer-events-none">
                <div className="flex items-center justify-between pointer-events-auto mb-4">
                    <div className="flex items-center gap-3 bg-background/80 dark:bg-background-dark/80 backdrop-blur-md p-1.5 pr-4 rounded-full border border-border/50 dark:border-white/5 shadow-2xl">
                        <Avatar className="size-10 border border-border/50 dark:border-white/10 shadow-lg">
                            <AvatarImage src={driver?.photoUrl} />
                            <AvatarFallback className="bg-secondary text-primary font-black">{driver?.firstName[0]}</AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                            <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest opacity-60">Pilot</span>
                            <span className="text-sm font-black uppercase tracking-tighter text-foreground">{driver?.firstName} {driver?.lastName[0]}.</span>
                        </div>
                    </div>
                    
                    <div className="flex gap-2">
                        <Button variant="ghost" size="icon" className="size-10 rounded-full bg-background/80 dark:bg-background-dark/80 backdrop-blur-md border border-border/50 dark:border-white/5 shadow-lg active:scale-95 transition-all">
                            <Search size={20} />
                        </Button>
                        <Button variant="ghost" size="icon" className="size-10 rounded-full bg-background/80 dark:bg-background-dark/80 backdrop-blur-md border border-border/50 dark:border-white/5 shadow-lg active:scale-95 transition-all" onClick={() => router.push('/driver/profile')}>
                            <Settings size={20} />
                        </Button>
                    </div>
                </div>

                <div className="flex gap-2 overflow-x-auto no-scrollbar pointer-events-auto pb-2 animate-in slide-in-from-left-4 duration-700">
                    <div className={cn(
                        "flex h-9 shrink-0 items-center gap-x-2 rounded-full border px-3 backdrop-blur-md transition-colors",
                        driver?.isOnline ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500" : "bg-slate-500/10 border-slate-500/20 text-slate-400"
                    )}>
                        <div className={cn("size-2 rounded-full shadow-lg", driver?.isOnline ? "bg-emerald-500 animate-pulse" : "bg-slate-500")}></div>
                        <span className="text-[10px] font-black uppercase tracking-widest">{driver?.isOnline ? 'Online' : 'Offline'}</span>
                    </div>
                    
                    <div className="flex h-9 shrink-0 items-center gap-x-2 rounded-full bg-background/90 dark:bg-background-dark/90 border border-border/50 dark:border-white/10 px-3 backdrop-blur-md shadow-sm">
                        <DollarSign className="size-4 text-primary" />
                        <span className="text-foreground text-sm font-black tracking-tighter">₣{wallet?.balance?.toLocaleString() || '0.00'}</span>
                    </div>
                    
                    <div className="flex h-9 shrink-0 items-center gap-x-2 rounded-full bg-background/90 dark:bg-background-dark/90 border border-border/50 dark:border-white/10 px-3 backdrop-blur-md shadow-sm">
                        <Satellite className={cn("size-4", driverLocation ? "text-primary" : "text-muted-foreground")} />
                        <span className="text-muted-foreground text-[10px] font-black uppercase tracking-widest">{driverLocation ? 'GPS Strong' : 'Syncing...'}</span>
                    </div>
                </div>
            </div>

            {/* MAP NAVIGATION CONTROLS */}
            <div className="absolute right-4 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-3 pointer-events-auto">
                <Button variant="secondary" size="icon" className="size-11 rounded-xl bg-background/80 dark:bg-background-dark/80 backdrop-blur-md border border-border/50 dark:border-white/10 shadow-2xl hover:bg-secondary active:scale-90 transition-all">
                    <Layers size={20} />
                </Button>
                <div className="flex flex-col rounded-xl bg-background/80 dark:bg-background-dark/80 backdrop-blur-md border border-border/50 dark:border-white/10 shadow-2xl overflow-hidden">
                    <button onClick={() => setZoom(z => Math.min(z + 1, 20))} className="size-11 flex items-center justify-center hover:bg-primary hover:text-white active:bg-primary transition border-b border-border/50">
                        <Plus size={20} />
                    </button>
                    <button onClick={() => setZoom(z => Math.max(z - 1, 5))} className="size-11 flex items-center justify-center hover:bg-primary hover:text-white active:bg-primary transition">
                        <Minus size={20} />
                    </button>
                </div>
                <button className="size-11 rounded-xl bg-primary text-white shadow-neon active:scale-95 transition-all border-none flex items-center justify-center">
                    <Navigation size={20} />
                </button>
            </div>

            {/* LEFT SIDE MAP FILTERS */}
            <div className="absolute left-4 top-40 z-30 flex flex-col gap-3 pointer-events-auto items-start">
                <button className="flex items-center gap-2 pl-2 pr-4 py-2 rounded-xl bg-background/80 dark:bg-background-dark/80 border border-border/50 dark:border-white/5 shadow-2xl backdrop-blur-md group active:bg-primary/10 transition-all">
                    <TrafficCone className="text-primary size-5" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground group-hover:text-foreground transition-colors">Traffic</span>
                </button>
                <button className="flex items-center gap-2 pl-2 pr-4 py-2 rounded-xl bg-background/80 dark:bg-background-dark/80 border border-border/50 dark:border-white/5 shadow-2xl backdrop-blur-md group active:bg-primary/10 transition-all">
                    <Activity className="text-primary size-5" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground group-hover:text-foreground transition-colors">Heatmap</span>
                </button>
            </div>
            
            {/* MISSION DISPATCH BOTTOM SHEET */}
            {activeRequestNode && rideManifest ? (
                <div className={cn("relative z-40 rounded-t-[3rem] border-t border-border/50 w-full animate-in slide-in-from-bottom-full duration-700 pb-32 md:pb-6", isDark ? "bg-[#0f0f0f] shadow-[0_-15px_50px_rgba(0,0,0,0.8)] border-white/10" : "bg-white shadow-[0_-15px_50px_rgba(0,0,0,0.2)]")}>
                    <div className="w-full flex justify-center pt-4 pb-2">
                        <div className="h-1.5 w-16 rounded-full bg-border dark:bg-white/10 animate-pulse"></div>
                    </div>
                    
                    <div className="p-8 pt-4">
                        <div className="flex items-start justify-between mb-8">
                            <div className="flex items-center gap-4">
                                <div className="size-14 rounded-2xl bg-primary/20 flex items-center justify-center text-primary border border-primary/30 shadow-2xl">
                                    <Car size={32} className="animate-bounce" />
                                </div>
                                <div className="space-y-1">
                                    <h3 className="text-2xl font-black uppercase tracking-tighter leading-none">New Mission</h3>
                                    <div className="flex items-center gap-2 text-primary">
                                        <User size={14} />
                                        <span className="text-[10px] font-black uppercase tracking-[0.2em]">{rideManifest.userName}</span>
                                    </div>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-4xl font-black tracking-tighter leading-none">₣{rideManifest.fare.toLocaleString()}</p>
                                <p className="text-[9px] font-black text-primary uppercase tracking-[0.3em] mt-2">Verified Yield</p>
                            </div>
                        </div>

                        <div className="relative pl-4 mb-10 space-y-8">
                            <div className="absolute left-[15px] top-3 bottom-4 w-px border-l-2 border-dashed border-border dark:border-white/20"></div>
                            <div className="relative flex items-center gap-5">
                                <div className="relative z-10 size-3 rounded-full bg-primary ring-4 ring-background dark:ring-background-dark shadow-neon"></div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-1">Pick Up Hub</p>
                                    <p className="text-sm font-bold uppercase truncate pr-4">{rideManifest.pickupAddress}</p>
                                </div>
                            </div>
                            <div className="relative flex items-center gap-5">
                                <div className="relative z-10 size-3 rounded-none rotate-45 bg-foreground ring-4 ring-background dark:ring-background-dark"></div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mb-1">Drop Off Node</p>
                                    <p className="text-sm font-bold uppercase truncate pr-4">{rideManifest.dropoffAddress}</p>
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <Button variant="ghost" onClick={() => setActiveRequestNode(null)} className="flex-1 h-16 rounded-[1.5rem] bg-secondary/50 dark:bg-white/5 hover:bg-destructive/10 dark:hover:bg-destructive/10 text-muted-foreground hover:text-destructive font-black uppercase tracking-widest text-[11px] border border-border dark:border-white/5 transition-all">
                                <X size={18} className="mr-2" /> Decline
                            </Button>
                            <Button 
                                onClick={handleAcceptMission} 
                                disabled={isActionLoading} 
                                className="flex-[2] h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-2xl shadow-primary/40 group relative overflow-hidden active:scale-95"
                            >
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                <div className="flex items-center gap-3 relative z-10">
                                    {isActionLoading ? <Loader2 className="animate-spin" /> : <ShieldCheck size={20} />}
                                    <span>{isActionLoading ? 'LOCKING...' : 'AUTHORIZE MISSION'}</span>
                                </div>
                            </Button>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="relative z-40 bg-background/95 dark:bg-background-dark/95 backdrop-blur-xl rounded-t-[3rem] p-8 text-center border-t border-border/50 dark:border-white/5 shadow-2xl pb-32 md:pb-8">
                    <div className="flex flex-col items-center gap-3 opacity-40 grayscale group hover:opacity-100 hover:grayscale-0 transition-all duration-700">
                        <Activity className="size-10 text-primary animate-pulse" />
                        <div className="space-y-1">
                            <p className="text-xs font-black uppercase tracking-[0.3em] text-foreground">Scanning Grid Corridors</p>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Protocol Version v2.0.4 • Secure Node AM-04</p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function DriverMapPage() {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';

    const { isLoaded, loadError } = useGoogleMaps();

    if (!isKeyValid) {
        return (
            <div className="flex h-screen flex-col items-center justify-center p-8 text-center gap-6 bg-[#070707]">
                <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                    <ShieldAlert size={40} />
                </div>
                <div className="space-y-2">
                    <h2 className="text-2xl font-black uppercase tracking-tighter">Geospatial Protocol Offline</h2>
                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                        The mobility grid requires a valid API key to visualize mission corridors. Please initialize your environment settings.
                    </p>
                </div>
                <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => window.location.reload()}>
                    Verify Cluster
                </Button>
            </div>
        );
    }

    if (loadError) return <div className="flex h-screen items-center justify-center uppercase font-black text-primary p-8 text-center">Critical Map Hub Failure</div>;
    if (!isLoaded) return <LoadingSpinner />;

    return <DriverGridMapContent />;
}
