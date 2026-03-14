'use client';

/**
 * @fileOverview Redefined Lyft Pilot Active Mission Terminal.
 * Optimized mission commencement geometry with fluid scroll logic.
 * Corrected Firestore manifest path to point to the global rides registry.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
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
    ArrowRight,
    Loader2,
    Car,
    Plus,
    Minus,
    LocateFixed,
    ShieldAlert,
    Wallet,
    QrCode
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useDriverActions } from '@/hooks/useDriverActions';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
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
    paymentMethod: string;
    paymentStatus: string;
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
        </GoogleMap>
    );
}

function DriverRideTerminalContent() {
    const router = useRouter();
    const params = useParams();
    const rideId = params.rideId as string;
    const firestore = useFirestore();
    const { user: agentUser, isUserLoading } = useUser();
    const { toast } = useToast();
    const { markArrived, beginRide, finishRide, isActionLoading } = useDriverActions();

    const [ride, setRide] = useState<Ride | null>(null);
    const [customer, setCustomer] = useState<Customer | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [isDark, setIsDark] = useState(false);
    const [driverData, setDriverData] = useState<any>(null);
    const [routeInfo, setRouteInfo] = useState({ distance: '', duration: '', durationValue: 0 });
    const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);

    const handleRouteInfo = useCallback((info: { distance: string, duration: string, durationValue: number }) => {
        setRouteInfo(info);
    }, []);

    const arrivalTime = useMemo(() => {
        if (!routeInfo.durationValue) return format(new Date(), 'p');
        return format(new Date(Date.now() + routeInfo.durationValue * 1000), 'p');
    }, [routeInfo.durationValue]);

    useEffect(() => {
        setIsDark(document.documentElement.classList.contains('dark'));
        if (!firestore || !rideId) return;

        const rideRef = doc(firestore, 'rides', rideId);
        const unsubscribe = onSnapshot(rideRef, async (snap) => {
            if (snap.exists()) {
                const data = { id: snap.id, ...snap.data() } as Ride;
                setRide(data);
                setLoadError(null);

                if (data.status === 'completed' || data.status === 'cancelled') {
                    router.replace(`/driver/ride/${rideId}/complete`);
                    return;
                }

                if (data.driverId) {
                    const dSnap = await getDoc(doc(firestore, 'drivers', data.driverId));
                    if (dSnap.exists()) setDriverData(dSnap.data());
                }

                if (data.userId) {
                    const uSnap = await getDoc(doc(firestore, 'users', data.userId));
                    if (uSnap.exists()) setCustomer({ id: uSnap.id, ...uSnap.data() } as Customer);
                }
                setIsLoading(false);
            } else {
                setIsLoading(false);
                setLoadError('Mission manifest not found. It may have been cancelled or reassigned.');
            }
        }, (err) => {
            console.error('[DriverRide] Snapshot error:', err);
            setIsLoading(false);
            setLoadError('Unable to load mission details. Please check your connection.');
        });

        return () => unsubscribe();
    }, [firestore, rideId, router]);

    const handleFinishMission = async () => {
        if (!ride) return;
        
        const distanceMeters = routeInfo.distance ? parseFloat(routeInfo.distance) * 1000 : 5000;
        const durationMinutes = routeInfo.duration ? parseInt(routeInfo.duration) : 15;

        const result = await finishRide(ride.id, distanceMeters, durationMinutes);
        
        if (typeof result === 'object' && result.error === 'PAYMENT_REQUIRED') {
            setIsPaymentDialogOpen(true);
            return;
        }

        if (result === true) {
            router.replace(`/driver/ride/${ride.id}/complete`);
        }
    };

    if (isLoading || isUserLoading) return <LoadingSpinner />;

    if (loadError || !ride) {
        return (
            <div className="flex h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
                <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                    <ShieldAlert size={40} />
                </div>
                <div className="space-y-2">
                    <h2 className="text-2xl font-black uppercase tracking-tighter">Mission Unavailable</h2>
                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                        {loadError || 'Mission manifest could not be loaded.'}
                    </p>
                </div>
                <div className="flex gap-3">
                    <Button variant="outline" className="rounded-xl px-8 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => window.location.reload()}>
                        Retry
                    </Button>
                    <Button className="rounded-xl px-8 h-14 font-black uppercase tracking-widest text-[10px] bg-primary hover:bg-red-600" onClick={() => router.replace('/driver/dashboard')}>
                        Back to Dashboard
                    </Button>
                </div>
            </div>
        );
    }

    const hasArrived = ride.status === 'driver_arriving';
    const isInProgress = ride.status === 'in_progress';
    const settlementUrl = typeof window !== 'undefined' ? `${window.location.origin}/settle/ride/${ride.id}` : '';

    return (
        <div className="flex h-screen flex-col bg-background text-foreground font-display transition-colors duration-700 overflow-hidden">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm shrink-0">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Pilot Hub</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">#{ride.id.substring(0,8).toUpperCase()}</h1>
                    </div>
                </div>
                <Badge variant="outline" className="hidden sm:flex h-10 px-4 rounded-xl border-primary/20 text-primary font-black uppercase text-[10px] bg-primary/5">
                    <Activity size={14} className="mr-2 animate-pulse" /> Mission Active
                </Badge>
            </header>

            <main className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
                <section className="h-[40vh] lg:flex-1 relative bg-secondary/20 shrink-0 lg:min-h-full">
                    <RideTrackingMap ride={ride} driver={driverData} isDark={isDark} onRouteInfo={handleRouteInfo} />
                    <div className="absolute inset-0 bg-gradient-to-b from-background/20 via-transparent to-background/20 pointer-events-none"></div>
                    <div className="absolute right-4 top-4 flex flex-col gap-2 z-10">
                        <button className="size-10 bg-background/80 backdrop-blur-md rounded-xl flex items-center justify-center border border-border shadow-xl active:scale-90 transition-transform"><Plus size={20} /></button>
                        <button className="size-10 bg-background/80 backdrop-blur-md rounded-xl flex items-center justify-center border border-border shadow-xl active:scale-90 transition-transform"><Minus size={20} /></button>
                        <button className="size-10 bg-primary rounded-xl flex items-center justify-center text-white shadow-neon mt-2 active:scale-90 transition-transform"><LocateFixed size={20} /></button>
                    </div>
                </section>

                <section className="flex-1 lg:w-[420px] lg:flex-none bg-background border-t lg:border-t-0 lg:border-l border-border/50 shadow-2xl flex flex-col z-30 overflow-hidden">
                    <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
                        <div className="p-8 space-y-10">
                            <div className="text-center space-y-2">
                                <h2 className="text-2xl font-black uppercase tracking-tighter leading-none">{ride.status.replace(/_/g, ' ')}</h2>
                                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-60">Mobility Terminal Node</p>
                            </div>

                            <div className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-sm space-y-8 relative overflow-hidden group">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>
                                <div className="flex items-center gap-5">
                                    <div className="relative">
                                        <Avatar className="size-16 rounded-[1.5rem] border-2 border-primary/20 p-0.5 shadow-xl">
                                            <AvatarImage src={customer?.photoURL} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary uppercase text-lg">{customer?.firstName?.[0] || 'U'}</AvatarFallback>
                                        </Avatar>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Passenger</span>
                                        <h3 className="text-lg font-black uppercase tracking-tighter truncate text-foreground">{customer?.firstName} {customer?.lastName}</h3>
                                        <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black mt-2 w-fit">
                                            <Star size={10} className="fill-current" /> <span>{customer?.rating || '5.0'}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-6 relative pl-2 border-l-2 border-dashed border-border/50 ml-2">
                                    <div className="flex items-start gap-5 relative">
                                        <div className="size-3 rounded-full bg-primary absolute -left-[11px] top-1.5 border-4 border-card"></div>
                                        <div className="min-w-0">
                                            <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Pick Up Point</span>
                                            <p className="text-xs font-black uppercase truncate text-foreground">{ride.pickupAddress}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-5 relative">
                                        <div className="size-3 rounded-none rotate-45 bg-foreground absolute -left-[11px] top-1.5 border-4 border-card"></div>
                                        <div className="min-w-0">
                                            <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Destination Hub</span>
                                            <p className="text-xs font-black uppercase truncate text-foreground">{ride.dropoffAddress}</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="pt-6 border-t border-border/10 flex items-center justify-between">
                                    <div className="flex flex-col">
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Est. Fare</span>
                                        <span className="text-xl font-black text-primary tracking-tighter">₣ {(ride.fare || 0).toLocaleString()}</span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Route Data</span>
                                        <p className="text-xs font-black uppercase text-foreground">{routeInfo.distance || '--'} • {routeInfo.duration || '--'}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="p-6 bg-background border-t border-border/50 space-y-4 shrink-0 pb-10 sticky bottom-0 z-40">
                        <div className="grid grid-cols-2 gap-4">
                            <Button asChild variant="outline" className="h-14 rounded-2xl border-border bg-secondary/30 hover:bg-primary/5 flex flex-col gap-1 transition-all">
                                <Link href={ride.chatId ? `/chat/${ride.chatId}` : '#'}>
                                    <MessageSquare size={18} className="text-primary" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Chat</span>
                                </Link>
                            </Button>
                            <Button variant="outline" className="h-14 rounded-2xl border-border bg-secondary/30 hover:bg-primary/5 flex flex-col gap-1 transition-all" asChild>
                                <a href={`tel:${customer?.phoneNumber || ''}`}>
                                    <Phone size={18} className="text-primary" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Call Hub</span>
                                </a>
                            </Button>
                        </div>

                        <Button 
                            onClick={() => {
                                if (hasArrived) beginRide(ride.id);
                                else if (isInProgress) handleFinishMission();
                                else markArrived(ride.id);
                            }} 
                            disabled={isActionLoading}
                            className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-[1.5rem] text-sm uppercase tracking-[0.2em] shadow-2xl transition-all active:scale-[0.98] group"
                        >
                            {isActionLoading ? <Loader2 className="animate-spin mr-2" /> : null}
                            <span>{hasArrived ? 'Start Mission' : (isInProgress ? 'Finish Mission' : 'I Have Arrived')}</span>
                        </Button>
                    </div>
                </section>
            </main>

            <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-4">
                            <Wallet size={28} />
                        </div>
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter">Settlement Required</DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            User wallet node has insufficient liquidity.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-8 space-y-8">
                        <div className="bg-secondary/20 p-6 rounded-[1.5rem] border border-border/50 text-center">
                            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-60">Final Manifest Fare</span>
                            <h3 className="text-4xl font-black tracking-tighter text-foreground mt-2">₣ {ride.fare.toLocaleString()}</h3>
                        </div>

                        <div className="flex flex-col gap-4">
                            <div className="flex items-center justify-center p-4 bg-white rounded-2xl shadow-inner border border-slate-100">
                                <img 
                                    src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(settlementUrl)}&color=ec1313&bgcolor=ffffff`}
                                    alt="Payment QR"
                                    className="size-40 object-contain"
                                />
                            </div>
                            <p className="text-[10px] text-center font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                                Client must scan this code to fulfill the mission fare via EataPay or Mobile Money.
                            </p>
                        </div>

                        <div className="flex gap-3">
                            <Button variant="outline" className="flex-1 h-14 rounded-xl font-black text-[10px] uppercase tracking-widest gap-2" onClick={() => navigator.clipboard.writeText(settlementUrl).then(() => toast({ title: "Link Secured" }))}>
                                <Share size={16} /> Copy Link
                            </Button>
                            <Button className="flex-1 h-14 rounded-xl bg-primary hover:bg-red-600 font-black text-[10px] uppercase tracking-widest" onClick={() => setIsPaymentDialogOpen(false)}>
                                Done
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default function DriverRidePage() {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';

    const { isLoaded, loadError } = useLoadScript({
        googleMapsApiKey: isKeyValid ? apiKey : '',
        libraries,
    });

    if (!isKeyValid) {
        return (
            <div className="flex h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
                <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                    <ShieldAlert size={40} />
                </div>
                <div className="space-y-2">
                    <h2 className="text-2xl font-black uppercase tracking-tighter">Geospatial Node Offline</h2>
                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                        The mobility grid requires a valid API key.
                    </p>
                </div>
                <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => window.location.reload()}>
                    Re-initialize Cluster
                </Button>
            </div>
        );
    }

    if (loadError) return <div className="flex h-screen items-center justify-center uppercase font-black text-primary p-8 text-center bg-background">Map Node Failure</div>;
    if (!isLoaded) return <LoadingSpinner />;

    return (
        <Suspense fallback={<LoadingSpinner />}>
            <DriverRideTerminalContent />
        </Suspense>
    );
}