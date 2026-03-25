'use client';

/**
 * @fileOverview Redefined Horizon Mobility Tracking Terminal.
 * Featuring real-time mission synchronization and dynamic ETA calculation.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useDoc, useFirestore } from '@/firebase';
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
    Map as MapIcon,
    ShieldAlert
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';
import { updateMissionStatusAction } from '@/app/admin/admin-actions';
import { cn } from '@/lib/utils';
import Image from 'next/image';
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

type Driver = {
    id: string;
    firstName: string;
    lastName: string;
    rating: number;
    vehicleDetails: {
        model: string;
        color: string;
        licensePlate: string;
    };
    location?: { latitude: number; longitude: number };
    photoUrl?: string;
    phoneNumber?: string;
    isVerified?: boolean;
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
    driver: Driver | null, 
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
                    bounds.extend({ lat: ride.pickupCoords!.latitude, lng: ride.pickupCoords!.longitude });
                    bounds.extend({ lat: ride.dropoffCoords!.latitude, lng: ride.dropoffCoords!.longitude });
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
                        polylineOptions: { strokeColor: '#f20d0d', strokeWeight: 5, strokeOpacity: 0.8 } 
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

export default function RideStatusPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const params = useParams();
    const rideId = params.rideId as string;
    const firestore = useFirestore();
    const { toast } = useToast();

    const [ride, setRide] = useState<Ride | null>(null);
    const [driver, setDriver] = useState<Driver | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isCancelling, setIsCancelling] = useState(false);
    const [hasTimedOut, setHasTimedOut] = useState(false);
    const [isDark, setIsDark] = useState(false);
    const [routeInfo, setRouteInfo] = useState({ distance: '', duration: '', durationValue: 0 });

    const { isLoaded, loadError } = useLoadScript({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        libraries,
    });

    const handleRouteInfo = useCallback((info: { distance: string, duration: string, durationValue: number }) => {
        setRouteInfo(info);
    }, []);

    const arrivalTime = useMemo(() => {
        if (!routeInfo.durationValue) return format(new Date(), 'p');
        return format(new Date(Date.now() + routeInfo.durationValue * 1000), 'p');
    }, [routeInfo.durationValue]);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
        
        if (!user || !firestore || !rideId) return;

        const rideRef = doc(firestore, 'rides', rideId);
        
        const unsubscribe = onSnapshot(rideRef, async (rideSnap) => {
            if (rideSnap.exists()) {
                const rideData = rideSnap.data() as Ride;
                setRide(rideData);

                if (rideData.status === 'completed' || rideData.status === 'cancelled') {
                    router.push(`/ride/${rideId}/complete`);
                    return;
                }

                if (rideData.status === 'searching' && rideData.createdAt) {
                    const createdDate = rideData.createdAt.toDate ? rideData.createdAt.toDate() : new Date(rideData.createdAt.seconds * 1000);
                    const elapsed = (Date.now() - createdDate.getTime()) / 1000;
                    if (elapsed >= 120) {
                        setHasTimedOut(true);
                    }
                }

                if (rideData.driverId && (!driver || driver.id !== rideData.driverId)) {
                    onSnapshot(doc(firestore, 'drivers', rideData.driverId), (dSnap) => {
                        if (dSnap.exists()) {
                            setDriver({ id: dSnap.id, ...dSnap.data() } as Driver);
                        }
                    });
                } else if (!rideData.driverId) {
                    setDriver(null);
                }
                setIsLoading(false);
            } else {
                router.replace('/dashboard');
            }
        }, () => setIsLoading(false));

        return () => unsubscribe();
    }, [user, firestore, rideId, router]);

    useEffect(() => {
        if (ride?.status === 'searching' && !hasTimedOut) {
            const timer = setTimeout(() => {
                setHasTimedOut(true);
            }, 120000);
            return () => clearTimeout(timer);
        }
    }, [ride?.status, hasTimedOut]);

    const handleCancel = async () => {
        if (!ride) return;
        setIsCancelling(true);
        try {
            const result = await cancelMissionAndRefund({ missionId: ride.id, missionType: 'Ride' });
            if (result.success) {
                toast({ title: "Mission Terminated", description: "Funds returned to wallet node." });
                router.push('/dashboard');
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Protocol Failure", description: e.message });
        } finally {
            setIsCancelling(false);
        }
    };

    const handleForwardToWhatsApp = async () => {
        if (!ride) return;
        
        try {
            await updateMissionStatusAction('ride', ride.id, 'whatsapp');
            const supportNumber = "237676998732";
            const message = `Hello Eatalyft Support, I need manual pilot matching for my mission.
            
MISSION MANIFEST:
Ride ID: #${ride.id.substring(0, 8).toUpperCase()}
Pickup: ${ride.pickupAddress}
Dropoff: ${ride.dropoffAddress}
Verified Fare: ₣${ride.fare.toLocaleString()}

Please synchronize a pilot to this node.`;

            const waLink = `https://wa.me/${supportNumber}?text=${encodeURIComponent(message)}`;
            window.open(waLink, '_blank');
            toast({ title: "Protocol Forwarded", description: "Mission intelligence dispatched to support proxy." });
            router.push('/dashboard');
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Forwarding Error", description: e.message });
        }
    };

    if (isUserLoading || isLoading || !isLoaded) return <LoadingSpinner />;
    if (!ride) return null;

    if (!driver || ride.status === 'searching' || ride.status === 'whatsapp') {
        const mapBgImage = PlaceHolderImages.find(p => p.id === 'map-background');
        return (
            <div className="flex h-screen flex-col bg-background text-foreground font-display overflow-hidden animate-in fade-in duration-1000 transition-colors">
                <header className="p-6 pt-12 flex justify-between items-center bg-gradient-to-b from-background via-background/80 to-transparent relative z-20">
                    <Button variant="ghost" size="icon" className="rounded-full bg-secondary/50" onClick={() => router.push('/dashboard')}>
                        <ArrowLeft />
                    </Button>
                    <div className="flex flex-col items-center">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Horizon Cluster</span>
                        <h1 className="text-sm font-black uppercase tracking-tighter">
                            {ride.status === 'whatsapp' ? 'Manual Coordination' : 'Searching for Pilot'}
                        </h1>
                    </div>
                    <div className="size-10" />
                </header>

                <main className="flex-1 flex flex-col items-center justify-center p-8 relative">
                    <div className="absolute inset-0 z-0">
                        {mapBgImage && <Image src={mapBgImage.imageUrl} alt="" fill className="object-cover opacity-20 grayscale" />}
                        <div className="absolute inset-0 bg-[radial-gradient(circle,_transparent_0%,_hsl(var(--background))_80%)]"></div>
                    </div>

                    <div className="relative z-10 flex flex-col items-center gap-12 w-full">
                        <div className="relative size-48">
                            <div className={cn("absolute inset-0 rounded-full border-2 border-primary/20 animate-ping", ride.status === 'whatsapp' && "border-green-500/20")}></div>
                            <div className={cn("absolute inset-4 rounded-full border-2 border-primary/40 animate-ping [animation-delay:0.5s]", ride.status === 'whatsapp' && "border-green-500/40")}></div>
                            <div className="absolute inset-0 flex items-center justify-center">
                                <div className={cn(
                                    "size-20 rounded-[1.5rem] flex items-center justify-center shadow-2xl border-4 border-background relative overflow-hidden transition-colors duration-700",
                                    ride.status === 'whatsapp' ? "bg-green-500 shadow-green-500/40" : "bg-primary shadow-primary/40"
                                )}>
                                    {ride.status === 'whatsapp' ? <MessageCircle className="text-white size-10" /> : <Car className="text-white size-10" />}
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent"></div>
                                </div>
                            </div>
                        </div>

                        {hasTimedOut && ride.status === 'searching' ? (
                            <div className="text-center space-y-6 w-full max-w-sm animate-in zoom-in-95 duration-700">
                                <div className="space-y-2">
                                    <h2 className="text-2xl font-black uppercase tracking-tighter">Grid Latency Detected</h2>
                                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                                        The cluster is taking longer than expected to sync a pilot. Forward to our manual dispatch node?
                                    </p>
                                </div>
                                <Button 
                                    onClick={handleForwardToWhatsApp}
                                    className="w-full h-16 bg-green-600 hover:bg-green-700 text-white font-black rounded-2xl flex items-center justify-between px-8 shadow-xl shadow-green-600/20 active:scale-[0.98] transition-all group"
                                >
                                    <div className="flex flex-col items-start leading-none">
                                        <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">Human Coordination</span>
                                        <span className="text-sm uppercase tracking-[0.2em]">Forward to WhatsApp</span>
                                    </div>
                                    <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10">
                                        <ArrowRight size={20} />
                                    </div>
                                </Button>
                            </div>
                        ) : (
                            <div className="text-center space-y-3">
                                <h2 className="text-3xl font-black uppercase tracking-tighter">
                                    {ride.status === 'whatsapp' ? 'Support Proxy Active' : 'Syncing Protocol'}
                                </h2>
                                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[200px] leading-relaxed">
                                    {ride.status === 'whatsapp' 
                                        ? 'Our administrative pilots are reviewing your manifest now.' 
                                        : 'Connecting your mission to the nearest available pilot...'}
                                </p>
                            </div>
                        )}
                    </div>
                </main>

                <footer className="p-8 bg-background/90 backdrop-blur-xl border-t border-border/50 relative z-20 space-y-6">
                    <div className="flex items-center justify-between p-5 rounded-[1.5rem] bg-secondary/30 border border-border/50 shadow-inner">
                        <div className="flex items-center gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"><Navigation size={20}/></div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-[9px] font-black text-muted-foreground uppercase">Destination Hub</span>
                                <p className="text-xs font-bold uppercase truncate max-w-[180px]">{ride.dropoffAddress}</p>
                            </div>
                        </div>
                        <div className="text-right">
                            <span className="text-[9px] font-black text-muted-foreground uppercase">Reserved</span>
                            <p className="text-lg font-black text-primary">₣{(ride.fare || 0).toLocaleString()}</p>
                        </div>
                    </div>
                    <Button onClick={handleCancel} disabled={isCancelling} variant="outline" className="w-full h-14 rounded-2xl border-border bg-transparent text-muted-foreground font-black uppercase tracking-widest text-[10px] hover:bg-destructive hover:text-white transition-all">
                        {isCancelling ? 'ABORTING...' : 'ABORT MISSION'}
                    </Button>
                </footer>
            </div>
        );
    }

    return (
        <div className="flex h-screen w-full overflow-hidden bg-background text-foreground font-display transition-colors duration-700 antialiased flex-col">
            <header className="absolute top-0 left-0 right-0 z-50 pt-12 px-6 flex items-center justify-between pointer-events-none">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 text-foreground pointer-events-auto shadow-xl active:scale-95 transition-all" onClick={() => router.push('/dashboard')}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col items-center pointer-events-auto bg-card/40 backdrop-blur-md px-4 py-1.5 rounded-2xl border border-border/50 shadow-xl">
                    <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Pilot Synchronized</span>
                    <h2 className="text-xs font-black uppercase tracking-widest mt-0.5">#{ride.id.substring(0,8)}</h2>
                </div>
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 text-foreground pointer-events-auto shadow-xl">
                    <Share size={18} />
                </Button>
            </header>

            <div className="flex-1 relative">
                <RideTrackingMap ride={ride} driver={driver} isDark={isDark} onRouteInfo={handleRouteInfo} />
                <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-transparent to-background/20 pointer-events-none"></div>
            </div>

            <div className="relative z-30 bg-background/95 backdrop-blur-2xl border-t border-border/50 rounded-t-[3rem] shadow-[0_-20px_50px_rgba(0,0,0,0.1)] flex flex-col transition-all duration-700 max-h-[80vh] md:max-h-none overflow-hidden">
                <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mt-4 mb-2 shrink-0"></div>
                
                <div className="flex-1 overflow-y-auto p-8 space-y-8 pb-40">
                    
                    {/* Live Intelligence HUD */}
                    <section className="bg-card/50 rounded-[2.5rem] p-1 border border-border/50 shadow-inner group">
                        <div className="p-8 rounded-[2.2rem] bg-secondary/30 relative overflow-hidden">
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>
                            
                            <div className="flex flex-col gap-8 relative z-10">
                                <div className="flex items-start justify-between">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 mb-2">
                                            <div className="relative flex h-2 w-2">
                                                <div className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></div>
                                                <div className="relative inline-flex rounded-full h-2 w-2 bg-primary"></div>
                                            </div>
                                            <span className="text-primary font-black text-[10px] uppercase tracking-[0.2em]">{ride.status.replace('_', ' ')}</span>
                                        </div>
                                        <h2 className="text-5xl font-black tracking-tighter text-foreground leading-none">{routeInfo.duration || 'Syncing...'}</h2>
                                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] mt-3 opacity-60">Estimated to Destination Hub</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-foreground font-black text-2xl tracking-tighter leading-none">{arrivalTime}</p>
                                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] mt-2 opacity-60">Estimated Sync</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    <div className="flex justify-between items-start">
                        <div className="flex items-center gap-5">
                            <div className="relative shrink-0">
                                <Avatar className="size-20 border-4 border-background p-0.5 shadow-xl rounded-[1.5rem]">
                                    <AvatarImage src={driver.photoUrl} className="object-cover" />
                                    <AvatarFallback className="font-black bg-secondary text-primary uppercase text-lg">{driver.firstName[0]}</AvatarFallback>
                                </Avatar>
                                {driver.isVerified && (
                                    <div className="absolute -bottom-1 -right-1 bg-primary text-white rounded-full size-7 flex items-center justify-center border-4 border-background shadow-lg">
                                        <ShieldCheck size={14} />
                                    </div>
                                )}
                            </div>
                            <div className="flex flex-col min-w-0">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-2xl font-black uppercase tracking-tighter truncate leading-none">{driver.firstName} {driver.lastName[0]}.</h3>
                                    <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20 shadow-sm">
                                        <Star size={10} className="text-amber-500 fill-current" />
                                        <span>{driver.rating}</span>
                                    </div>
                                </div>
                                <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mt-2">{driver.vehicleDetails.color} {driver.vehicleDetails.model}</p>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60 font-mono">{driver.vehicleDetails.licensePlate}</p>
                            </div>
                        </div>
                        <Badge variant="outline" className="border-primary/20 text-primary bg-primary/5 font-black uppercase text-[8px] px-3 py-1 shadow-sm">
                            NODE MATCHED
                        </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        {ride.chatId ? (
                            <Button variant="outline" className="h-16 rounded-[1.5rem] border-border bg-secondary/30 hover:bg-secondary flex flex-col gap-1 active:scale-95 group transition-all" asChild>
                                <Link href={`/chat/${ride.chatId}`}>
                                    <MessageSquare className="size-5 text-primary group-hover:scale-110 transition-transform" />
                                    <span className="text-[10px] font-black uppercase tracking-widest text-foreground">Secure Chat</span>
                                </Link>
                            </Button>
                        ) : (
                            <Button disabled variant="outline" className="h-16 rounded-[1.5rem] border-border bg-secondary/10 flex flex-col gap-1 opacity-40">
                                <Loader2 className="size-5 animate-spin" />
                                <span className="text-[10px] font-black uppercase tracking-widest">Syncing Comms</span>
                            </Button>
                        )}
                        <Button className="h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 shadow-xl shadow-primary/30 flex flex-col gap-1 active:scale-95 group transition-all" asChild>
                            <a href={`tel:${driver.phoneNumber || ''}`}>
                                <Phone className="size-5 text-white group-hover:scale-110 transition-transform" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-white">Direct Proxy</span>
                            </a>
                        </Button>
                    </div>

                    <div className="bg-secondary/30 rounded-[2rem] p-6 border border-border/50 shadow-inner group">
                        <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-3">
                                <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 text-primary">
                                    <MapIcon size={20} />
                                </div>
                                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground opacity-60">Route Intelligence</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="size-1.5 rounded-full bg-green-500 animate-pulse"></div>
                                <span className="text-[9px] font-black uppercase tracking-widest text-green-500">Live Grid Sync</span>
                            </div>
                        </div>
                        
                        <div className="space-y-6 relative pl-2">
                            <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-border/50"></div>
                            <div className="flex items-start gap-5 relative z-10">
                                <div className="size-3 rounded-full bg-primary absolute -left-[11px] top-1.5 border-4 border-card"></div>
                                <div className="min-w-0">
                                    <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Pick-Up Corridor</span>
                                    <p className="text-xs font-black uppercase truncate pr-4 text-foreground">{ride.pickupAddress}</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-5 relative z-10">
                                <div className="size-3 rounded-none rotate-45 bg-foreground absolute -left-[11px] top-1.5 border-4 border-card"></div>
                                <div className="min-w-0">
                                    <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Drop-Off Node</span>
                                    <p className="text-xs font-black uppercase truncate pr-4 text-foreground">{ride.dropoffAddress}</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="pt-4 flex flex-col items-center gap-4 text-center opacity-40 pb-10">
                        <p className="text-[9px] font-black uppercase tracking-[0.4em] leading-relaxed">
                            Horizon Mobility Protocol • AM-04-CM
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
