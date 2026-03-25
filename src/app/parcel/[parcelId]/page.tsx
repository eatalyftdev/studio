'use client';

/**
 * @fileOverview Redefined Horizon Parcel Tracking Terminal.
 * Synchronized mission manifest with optimized scroll architecture for users.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Share, 
    MapPin, 
    Clock, 
    ShieldCheck, 
    CheckCircle2, 
    Navigation, 
    Phone, 
    MessageSquare, 
    Star, 
    Box,
    Activity,
    Plus,
    Minus,
    LocateFixed,
    Package
} from 'lucide-react';
import { GoogleMap, useLoadScript, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import BottomNav from '@/components/bottom-nav';

type Parcel = {
  id: string;
  trackingId: string;
  pickupLocation: string;
  dropoffLocation: string;
  price: number;
  status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled' | 'assigned';
  createdAt: any;
  agentId?: string;
  itemName?: string;
  packageWeight?: number;
  userId: string;
  pickupCoords?: { lat: number, lng: number };
  dropoffCoords?: { lat: number, lng: number };
  chatId?: string;
};

type Agent = {
    id: string;
    firstName: string;
    lastName: string;
    rating: number;
    photoUrl?: string;
    isVerified?: boolean;
    currentLocation?: { latitude: number; longitude: number };
    phoneNumber?: string;
};

const libraries: ('places')[] = ['places'];
const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
];

function TrackingMap({ parcel, agent, isDark, onRouteInfo }: { 
    parcel: Parcel, 
    agent: Agent | null, 
    isDark: boolean,
    onRouteInfo: (info: { distance: string, duration: string }) => void 
}) {
    const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
    const mapRef = useRef<google.maps.Map | null>(null);

    useEffect(() => {
        if (!window.google || !parcel.pickupCoords || !parcel.dropoffCoords) return;
        const svc = new google.maps.DirectionsService();
        svc.route({
            origin: parcel.pickupCoords,
            destination: parcel.dropoffCoords,
            travelMode: google.maps.TravelMode.DRIVING,
        }, (res, stat) => {
            if (stat === 'OK' && res) {
                setDirections(res);
                const leg = res.routes[0].legs[0];
                onRouteInfo({
                    distance: leg.distance?.text || '',
                    duration: leg.duration?.text || ''
                });
                if (mapRef.current) {
                    const bounds = new google.maps.LatLngBounds();
                    bounds.extend(parcel.pickupCoords!);
                    bounds.extend(parcel.dropoffCoords!);
                    if (agent?.currentLocation) {
                        bounds.extend({ lat: agent.currentLocation.latitude, lng: agent.currentLocation.longitude });
                    }
                    mapRef.current.fitBounds(bounds, 100);
                }
            }
        });
    }, [parcel.pickupCoords, parcel.dropoffCoords, agent?.currentLocation, onRouteInfo]);

    return (
        <GoogleMap 
            onLoad={(m) => { mapRef.current = m; }}
            mapContainerStyle={{ width: '100%', height: '100%' }} 
            center={parcel.pickupCoords || { lat: 4.04, lng: 9.7 }} 
            zoom={13} 
            options={{ disableDefaultUI: true, styles: isDark ? darkMapStyle : [] }}
        >
            {directions && <DirectionsRenderer directions={directions} options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#f20d0d', strokeOpacity: 0.8, strokeWeight: 6 } }} />}
            {agent?.currentLocation && <MarkerF position={{ lat: agent.currentLocation.latitude, lng: agent.currentLocation.longitude }} icon={{ url: '/car-icon.svg', scaledSize: new window.google.maps.Size(40, 40), anchor: new window.google.maps.Point(20, 20) }} />}
            {parcel.pickupCoords && <MarkerF position={parcel.pickupCoords} icon={{ url: '/home-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }} />}
            {parcel.dropoffCoords && <MarkerF position={parcel.dropoffCoords} icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(40, 40), anchor: new window.google.maps.Point(20, 40) }} />}
        </GoogleMap>
    );
}

function ParcelTrackingContent() {
    const router = useRouter();
    const params = useParams();
    const parcelId = params.parcelId as string;
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    
    const [parcel, setParcel] = useState<Parcel | null>(null);
    const [agent, setAgent] = useState<Agent | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isDark, setIsDark] = useState(false);
    const [routeInfo, setRouteInfo] = useState({ distance: '', duration: '' });

    const { isLoaded } = useLoadScript({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        libraries,
    });

    const handleRouteInfo = useCallback((info: { distance: string, duration: string }) => {
        setRouteInfo(info);
    }, []);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
        
        if (!firestore || !parcelId) return;

        const unsubParcel = onSnapshot(doc(firestore, 'parcels', parcelId), (snap) => {
            if (snap.exists()) {
                const data = { id: snap.id, ...snap.data() } as Parcel;
                setParcel(data);
                if (data.status === 'delivered') router.push(`/parcel/${parcelId}/complete`);
                if (data.agentId) {
                    onSnapshot(doc(firestore, 'agents', data.agentId), (aSnap) => {
                        if (aSnap.exists()) setAgent({ id: aSnap.id, ...aSnap.data() } as Agent);
                    });
                }
                setIsLoading(false);
            } else {
                setIsLoading(false);
                router.replace('/dashboard');
            }
        });

        return () => unsubParcel();
    }, [firestore, parcelId, router]);

    if (isLoading || isUserLoading || !isLoaded) return <LoadingSpinner />;
    if (!parcel) return null;

    const timeline = [
        { status: 'requested', label: 'Created', icon: CheckCircle2 },
        { status: 'assigned', label: 'Pilot Assigned', icon: ShieldCheck },
        { status: 'pickup', label: 'Secured', icon: Clock },
        { status: 'in_transit', label: 'In Transit', icon: Navigation },
        { status: 'delivered', label: 'Arrived', icon: MapPin },
    ];

    const currentIdx = ['requested', 'assigned', 'pickup', 'in_transit', 'delivered'].findIndex(s => s === parcel.status);
    const driverPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');

    return (
        <div className="relative h-svh w-full overflow-hidden bg-background text-foreground font-display transition-colors duration-700 flex flex-col">
            <div className="absolute inset-0 z-0">
                <TrackingMap parcel={parcel} agent={agent} isDark={isDark} onRouteInfo={handleRouteInfo} />
                <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-transparent to-background pointer-events-none"></div>
            </div>

            <header className="fixed top-0 left-0 right-0 z-50 pt-12 px-6 flex items-center justify-between pointer-events-none">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 pointer-events-auto shadow-sm active:scale-95 transition-all" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col items-center pointer-events-auto bg-card/40 backdrop-blur-md px-4 py-1.5 rounded-2xl border border-border/50 shadow-sm">
                    <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Logistics Hub</span>
                    <h2 className="text-xs font-black uppercase tracking-widest mt-0.5">#{parcel.trackingId}</h2>
                </div>
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 pointer-events-auto shadow-sm active:scale-95 transition-all" onClick={() => {}}><Share size={18} /></Button>
            </header>

            <main className="flex-1 flex flex-col lg:flex-row pointer-events-none relative z-10">
                <div className={cn(
                    "pointer-events-auto w-full md:w-[420px] mt-auto md:mt-0 transition-all duration-700 bg-background/95 md:bg-background/80 backdrop-blur-2xl border-t md:border-t-0 md:border-r border-border/50 shadow-2xl flex flex-col",
                    "max-h-[85vh] md:max-h-full overflow-hidden"
                )}>
                    <div className="md:hidden w-12 h-1.5 bg-muted rounded-full mx-auto mt-4 mb-2 shrink-0"></div>
                    <div className="flex-1 overflow-y-auto no-scrollbar pt-4 lg:pt-24 px-6 space-y-10 pb-40">
                        <section className="bg-card/50 rounded-[2.5rem] p-8 border border-border/50 shadow-inner relative overflow-hidden">
                            <div className="flex flex-col gap-8 relative z-10">
                                <div className="flex items-start justify-between">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 mb-2">
                                            <div className="size-2 rounded-full bg-primary animate-pulse"></div>
                                            <span className="text-primary font-black text-[10px] uppercase tracking-[0.2em]">{parcel.status.replace('_', ' ')}</span>
                                        </div>
                                        <h2 className="text-5xl font-black tracking-tighter text-foreground">{routeInfo.duration || 'Syncing...'}</h2>
                                        <p className="text-[10px] font-black text-muted-foreground uppercase mt-3 opacity-60">Estimated to Destination</p>
                                    </div>
                                </div>
                                <div className="h-px w-full bg-border/50"></div>
                                {agent && (
                                    <div className="flex items-center justify-between gap-4">
                                        <div className="flex items-center gap-4 min-w-0">
                                            <Avatar className="size-16 border-4 border-background p-0.5 shadow-xl rounded-[1.5rem]">
                                                <AvatarImage src={agent.photoUrl} className="object-cover" />
                                                <AvatarFallback className="font-black bg-secondary text-primary uppercase text-lg">{agent.firstName[0]}</AvatarFallback>
                                            </Avatar>
                                            <div className="flex flex-col min-w-0">
                                                <p className="text-foreground font-black text-lg uppercase tracking-tighter truncate leading-none">{agent.firstName} {agent.lastName[0]}.</p>
                                                <div className="flex items-center gap-2 mt-2">
                                                    <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20"><Star size={10} className="fill-current" /><span>{agent.rating?.toFixed(1) || '5.0'}</span></div>
                                                    <span className="text-[9px] font-black uppercase tracking-widest opacity-60">Pilot Node</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Button size="icon" variant="outline" className="size-12 rounded-2xl bg-background border-border/50 hover:bg-primary hover:text-white transition-all shadow-sm" asChild><a href={`tel:${agent.phoneNumber || ''}`}><Phone size={20}/></a></Button>
                                            <Button size="icon" className="size-12 rounded-2xl shadow-xl shadow-primary/30 active:scale-90" asChild><Link href={parcel.chatId ? `/chat/${parcel.chatId}` : '#'}><MessageSquare size={20}/></Link></Button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>

                        <section className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-sm space-y-10">
                            {timeline.map((step, index) => {
                                const isActive = index <= currentIdx;
                                const StepIcon = step.icon;
                                return (
                                    <div key={step.status} className={cn("flex gap-6 relative", !isActive && "opacity-20 grayscale")}>
                                        {index < timeline.length - 1 && <div className={cn("absolute left-[1.25rem] top-10 bottom-[-20px] w-px border-l-2 border-dashed transition-colors duration-1000", isActive ? "border-primary" : "border-border/50")}></div>}
                                        <div className={cn("relative z-10 size-10 rounded-2xl flex items-center justify-center shrink-0 border-2 transition-all", isActive ? "bg-primary/10 border-primary text-primary shadow-xl" : "bg-secondary border-border/50 text-muted-foreground")}><StepIcon size={20} /></div>
                                        <div className="flex flex-1 min-w-0 pt-1">
                                            <p className={cn("text-base font-black uppercase tracking-tight leading-none", isActive ? "text-foreground" : "text-muted-foreground")}>{step.label}</p>
                                            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground opacity-60">{isActive ? 'Verified' : 'Pending'}</p>
                                        </div>
                                    </div>
                                )
                            })}
                        </section>
                    </div>
                    <div className="p-6 lg:p-8 bg-background/95 border-t border-border/50 shrink-0 mb-32 lg:mb-0">
                        <Button className="w-full h-16 bg-secondary hover:bg-secondary/80 text-foreground font-black rounded-2xl text-xs uppercase tracking-widest active:scale-[0.98] transition-all" asChild>
                            <Link href="/dashboard">Hub Overview</Link>
                        </Button>
                    </div>
                </div>
            </main>
            {user && <BottomNav />}
        </div>
    );
}

export default function ParcelHubPage() {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';
    
    const { isLoaded, loadError } = useLoadScript({ 
        googleMapsApiKey: isKeyValid ? apiKey : '', 
        libraries 
    });

    if (!isKeyValid) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
                <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                    <Package size={40} />
                </div>
                <div className="space-y-2">
                    <h2 className="text-2xl font-black uppercase tracking-tighter">Logistics Terminal Offline</h2>
                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                        Geospatial intelligence requires a valid Google Maps API key. Please initialize your environment.
                    </p>
                </div>
                <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => window.location.reload()}>
                    Re-initialize Hub
                </Button>
            </div>
        );
    }

    if (loadError) return <div className="flex h-svh items-center justify-center text-primary font-black uppercase animate-pulse">Critical Map Node Failure. Verify API Manifest.</div>;
    if (!isLoaded) return <LoadingSpinner />;
    return <ParcelTrackingContent />;
}