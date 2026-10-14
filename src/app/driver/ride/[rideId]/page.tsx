'use client';

/**
 * @fileOverview Driver Active Mission Terminal.
 * Proper step flow: Accept → Arrived → Start → Complete
 * Cash payment: requires driver confirmation before completing.
 * Handles cancelled rides from customer side gracefully.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useMissionChat } from '@/hooks/use-mission-chat';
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
    Star,
    Activity,
    Loader2,
    Car,
    Plus,
    Minus,
    LocateFixed,
    ShieldAlert,
    Wallet,
    Banknote,
    AlertTriangle,
    CheckCheck
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useDriverActions } from '@/hooks/use-driver-actions';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { GoogleMap, DirectionsRenderer } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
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


// Step indicator
const STEPS = [
  { key: 'matched', label: 'En Route', desc: 'Heading to pickup' },
  { key: 'driver_arriving', label: 'Arrived', desc: 'At pickup point' },
  { key: 'in_progress', label: 'On Ride', desc: 'Mission in progress' },
  { key: 'completed', label: 'Done', desc: 'Mission complete' },
];

function getStepIndex(status: string): number {
  if (status === 'searching') return 0;
  if (status === 'matched') return 0;
  if (status === 'driver_arriving') return 1;
  if (status === 'in_progress') return 2;
  if (status === 'completed') return 3;
  return 0;
}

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
                <AdvancedMarker 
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
    const { markArrived, beginRide, finishRide, cancelRide, isActionLoading } = useDriverActions();

    const [ride, setRide] = useState<Ride | null>(null);
    const [customer, setCustomer] = useState<Customer | null>(null);

    const { chatId: resolvedChatId, isCreating: isChatCreating, openChat } = useMissionChat({
        missionType: 'ride',
        missionId: ride?.id,
        myUid: agentUser?.uid,
        otherPartyUid: ride?.userId,
        existingChatId: ride?.chatId,
    });
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [isDark, setIsDark] = useState(false);
    const [driverData, setDriverData] = useState<any>(null);
    const [routeInfo, setRouteInfo] = useState({ distance: '', duration: '', durationValue: 0 });
    const [showPaymentRequired, setShowPaymentRequired] = useState(false);
    const [showCashConfirm, setShowCashConfirm] = useState(false);
    const [showCancelledDialog, setShowCancelledDialog] = useState(false);
    const cancelledHandledRef = useRef(false);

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
                const data = { ...(snap.data() as Omit<Ride, 'id'>), id: snap.id };
                setRide(data);
                setLoadError(null);

                if (data.status === 'completed') {
                    router.replace(`/driver/ride/${rideId}/complete`);
                    return;
                }

                if (data.status === 'cancelled' && !cancelledHandledRef.current) {
                    cancelledHandledRef.current = true;
                    setShowCancelledDialog(true);
                    return;
                }

                if (data.driverId) {
                    const dSnap = await getDoc(doc(firestore, 'drivers', data.driverId));
                    if (dSnap.exists()) setDriverData(dSnap.data());
                }

                if (data.userId) {
                    const uSnap = await getDoc(doc(firestore, 'users', data.userId));
                    if (uSnap.exists()) setCustomer({ ...(uSnap.data() as Omit<Customer, 'id'>), id: uSnap.id });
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

    const handlePrimaryAction = async () => {
        if (!ride) return;
        const { status, paymentMethod } = ride;

        if (status === 'matched') {
            await markArrived(ride.id);
        } else if (status === 'driver_arriving') {
            await beginRide(ride.id);
        } else if (status === 'in_progress') {
            if (paymentMethod === 'cash') {
                setShowCashConfirm(true);
            } else {
                await doFinishRide();
            }
        }
    };

    const doFinishRide = async () => {
        if (!ride) return;
        const distanceMeters = routeInfo.distance ? parseFloat(routeInfo.distance) * 1000 : 5000;
        const durationMinutes = routeInfo.duration ? parseInt(routeInfo.duration) : 15;
        const result = await finishRide(ride.id, distanceMeters, durationMinutes);
        if (typeof result === 'object' && (result as { error?: string }).error === 'PAYMENT_REQUIRED') {
            setShowCashConfirm(false);
            setShowPaymentRequired(true);
            return;
        }
        if (result === true) {
            setShowCashConfirm(false);
            router.replace(`/driver/ride/${ride.id}/complete`);
        }
    };

    const handleCancelledAck = async () => {
        if (ride?.id) {
            await cancelRide(ride.id);
        }
        router.replace('/driver/dashboard');
    };

    const primaryLabel = useMemo(() => {
        if (!ride) return '';
        switch (ride.status) {
            case 'matched': return 'I Have Arrived';
            case 'driver_arriving': return 'Start Ride';
            case 'in_progress': return ride.paymentMethod === 'cash' ? 'Collect Cash & Complete' : 'Complete Ride';
            default: return 'Loading...';
        }
    }, [ride]);

    const settlementUrl = typeof window !== 'undefined' ? `${window.location.origin}/settle/ride/${rideId}` : '';

    if (isLoading || isUserLoading) return <LoadingSpinner />;

    if (loadError || !ride) {
        return (
            <div className={cn("flex h-screen flex-col items-center justify-center p-8 text-center gap-6", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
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

    const stepIndex = getStepIndex(ride.status);

    return (
        <div className={cn("flex h-screen flex-col text-foreground font-display transition-colors duration-700 overflow-hidden", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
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
                <div className="flex items-center gap-2">
                    {ride.paymentMethod === 'cash' && (
                        <Badge variant="outline" className="h-8 px-3 rounded-xl border-green-500/30 text-green-600 font-black text-[9px] uppercase gap-1.5">
                            <Banknote size={12} /> Cash
                        </Badge>
                    )}
                    <Badge variant="outline" className="hidden sm:flex h-10 px-4 rounded-xl border-primary/20 text-primary font-black uppercase text-[10px] bg-primary/5">
                        <Activity size={14} className="mr-2 animate-pulse" /> Mission Active
                    </Badge>
                </div>
            </header>

            {/* Step progress bar */}
            <div className={cn("flex items-center px-6 py-3 border-b border-border/30 gap-0 shrink-0", isDark ? "bg-[#0f0f0f]" : "bg-white")}>
                {STEPS.map((step, i) => (
                    <React.Fragment key={step.key}>
                        <div className={cn(
                            "flex flex-col items-center gap-1 flex-shrink-0",
                            i <= stepIndex ? "text-primary" : "text-muted-foreground/40"
                        )}>
                            <div className={cn(
                                "size-7 rounded-full flex items-center justify-center text-[10px] font-black border-2 transition-all",
                                i < stepIndex ? "bg-primary border-primary text-white" :
                                i === stepIndex ? "bg-primary/10 border-primary text-primary animate-pulse" :
                                "bg-secondary border-border"
                            )}>
                                {i < stepIndex ? <CheckCheck size={12} /> : i + 1}
                            </div>
                            <span className="text-[8px] font-black uppercase tracking-widest hidden sm:block">{step.label}</span>
                        </div>
                        {i < STEPS.length - 1 && (
                            <div className={cn(
                                "flex-1 h-0.5 mx-1 transition-all",
                                i < stepIndex ? "bg-primary" : "bg-border"
                            )} />
                        )}
                    </React.Fragment>
                ))}
            </div>

            <main className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
                <section className="h-[35vh] lg:flex-1 relative bg-secondary/20 shrink-0 lg:min-h-full">
                    <RideTrackingMap ride={ride} driver={driverData} isDark={isDark} onRouteInfo={handleRouteInfo} />
                    <div className="absolute inset-0 bg-gradient-to-b from-background/20 via-transparent to-background/20 pointer-events-none"></div>
                    <div className="absolute right-4 top-4 flex flex-col gap-2 z-10">
                        <button className="size-10 bg-background/80 backdrop-blur-md rounded-xl flex items-center justify-center border border-border shadow-xl active:scale-90 transition-transform"><Plus size={20} /></button>
                        <button className="size-10 bg-background/80 backdrop-blur-md rounded-xl flex items-center justify-center border border-border shadow-xl active:scale-90 transition-transform"><Minus size={20} /></button>
                        <button className="size-10 bg-primary rounded-xl flex items-center justify-center text-white shadow-neon mt-2 active:scale-90 transition-transform"><LocateFixed size={20} /></button>
                    </div>
                    {routeInfo.duration && (
                        <div className="absolute left-4 bottom-4 z-10 bg-background/90 backdrop-blur-md rounded-xl px-3 py-2 border border-border/50 shadow-xl">
                            <div className="flex items-center gap-2 text-xs font-black">
                                <Clock size={12} className="text-primary" />
                                <span>{routeInfo.duration}</span>
                                <span className="text-muted-foreground">•</span>
                                <span>{routeInfo.distance}</span>
                            </div>
                        </div>
                    )}
                </section>

                <section className={cn("flex-1 lg:w-[420px] lg:flex-none border-t lg:border-t-0 lg:border-l border-border/50 shadow-2xl flex flex-col z-30 overflow-hidden", isDark ? "bg-[#0f0f0f]" : "bg-white")}>
                    <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
                        <div className="p-6 space-y-6">
                            <div className="text-center space-y-1">
                                <h2 className="text-lg font-black uppercase tracking-tighter leading-none">
                                    {STEPS[stepIndex]?.label} — {STEPS[stepIndex]?.desc}
                                </h2>
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-60">Mobility Terminal Node</p>
                            </div>

                            <div className="bg-card rounded-[2.5rem] p-6 border border-border/50 shadow-sm space-y-6 relative overflow-hidden group">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>
                                <div className="flex items-center gap-4">
                                    <Avatar className="size-14 rounded-[1.5rem] border-2 border-primary/20 p-0.5 shadow-xl">
                                        <AvatarFallback className="font-black bg-secondary text-primary uppercase text-lg">{customer?.firstName?.[0] || 'U'}</AvatarFallback>
                                    </Avatar>
                                    <div className="flex-1 min-w-0">
                                        <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Passenger</span>
                                        <h3 className="text-base font-black uppercase tracking-tighter truncate text-foreground">{customer?.firstName} {customer?.lastName}</h3>
                                        <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black mt-1 w-fit">
                                            <Star size={10} className="fill-current" /> <span>{customer?.rating || '5.0'}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-4 relative pl-2 border-l-2 border-dashed border-border/50 ml-2">
                                    <div className="flex items-start gap-4 relative">
                                        <div className="size-2.5 rounded-full bg-primary absolute -left-[10px] top-1.5 border-4 border-card"></div>
                                        <div className="min-w-0">
                                            <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest block mb-0.5">Pickup</span>
                                            <p className="text-xs font-black uppercase truncate text-foreground">{ride.pickupAddress}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-4 relative">
                                        <div className="size-2.5 rounded-none rotate-45 bg-foreground absolute -left-[10px] top-1.5 border-4 border-card"></div>
                                        <div className="min-w-0">
                                            <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest block mb-0.5">Destination</span>
                                            <p className="text-xs font-black uppercase truncate text-foreground">{ride.dropoffAddress}</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="pt-4 border-t border-border/10 flex items-center justify-between">
                                    <div className="flex flex-col">
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Fare</span>
                                        <span className="text-2xl font-black text-primary tracking-tighter">₣ {(ride.fare || 0).toLocaleString()}</span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Payment</span>
                                        <p className={cn("text-xs font-black uppercase mt-0.5", ride.paymentMethod === 'cash' ? 'text-green-600' : 'text-primary')}>
                                            {ride.paymentMethod === 'cash' ? '💵 Cash' : ride.paymentMethod === 'wallet' ? '💳 Wallet' : '📱 Mobile'}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {ride.paymentMethod === 'cash' && ride.status === 'in_progress' && (
                                <div className="bg-green-500/10 border border-green-500/20 rounded-2xl p-4 flex items-start gap-3">
                                    <Banknote className="text-green-600 shrink-0 mt-0.5" size={18} />
                                    <div>
                                        <p className="text-xs font-black text-green-700 dark:text-green-400 uppercase tracking-widest">Cash Payment</p>
                                        <p className="text-[10px] text-green-600/80 mt-0.5 font-medium">When you reach the destination, collect ₣{(ride.fare || 0).toLocaleString()} from the passenger before tapping Complete.</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className={cn("p-6 border-t border-border/50 space-y-3 shrink-0 pb-10 sticky bottom-0 z-40", isDark ? "bg-[#0f0f0f]" : "bg-white")}>
                        <div className="grid grid-cols-2 gap-3">
                            <Button variant="outline" className="h-12 rounded-2xl border-border bg-secondary/30 hover:bg-primary/5 flex flex-col gap-0.5 transition-all active:scale-95" onClick={openChat} disabled={isChatCreating || !resolvedChatId}>
                                <MessageSquare size={16} className="text-primary" />
                                <span className="text-[10px] font-black uppercase tracking-widest">{isChatCreating ? '...' : 'Chat'}</span>
                            </Button>
                            <Button variant="outline" className="h-12 rounded-2xl border-border bg-secondary/30 hover:bg-primary/5 flex flex-col gap-0.5 transition-all" asChild>
                                <a href={`tel:${customer?.phoneNumber || ''}`}>
                                    <Phone size={16} className="text-primary" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Call</span>
                                </a>
                            </Button>
                        </div>

                        <Button 
                            onClick={handlePrimaryAction}
                            disabled={isActionLoading}
                            className={cn(
                                "w-full h-16 text-white font-black rounded-[1.5rem] text-sm uppercase tracking-[0.2em] shadow-2xl transition-all active:scale-[0.98]",
                                ride.status === 'in_progress' && ride.paymentMethod === 'cash' 
                                    ? "bg-green-600 hover:bg-green-700 shadow-green-600/20" 
                                    : "bg-primary hover:bg-red-600"
                            )}
                        >
                            {isActionLoading ? <Loader2 className="animate-spin mr-2" size={20} /> : null}
                            {ride.paymentMethod === 'cash' && ride.status === 'in_progress' ? (
                                <Banknote size={20} className="mr-2" />
                            ) : null}
                            <span>{primaryLabel}</span>
                        </Button>
                    </div>
                </section>
            </main>

            {/* Cash Collection Confirmation Dialog */}
            <Dialog open={showCashConfirm} onOpenChange={setShowCashConfirm}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-0 border-none shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
                    <DialogHeader className="p-8 bg-green-500/10 border-b border-green-500/20">
                        <div className="size-14 rounded-2xl bg-green-500/20 flex items-center justify-center text-green-600 mb-4">
                            <Banknote size={28} />
                        </div>
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter text-green-700 dark:text-green-400">Confirm Cash Collected</DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            Confirm you have received the cash payment from the passenger.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-8 space-y-6">
                        <div className="bg-secondary/20 p-6 rounded-[1.5rem] border border-border/50 text-center">
                            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-60">Amount to Collect</span>
                            <h3 className="text-4xl font-black tracking-tighter text-foreground mt-2">₣ {(ride?.fare || 0).toLocaleString()}</h3>
                            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mt-2">Cash Payment — collect before completing</p>
                        </div>

                        <div className="flex gap-3">
                            <Button 
                                variant="outline" 
                                className="flex-1 h-14 rounded-xl font-black text-[10px] uppercase tracking-widest"
                                onClick={() => setShowCashConfirm(false)}
                            >
                                Not Yet
                            </Button>
                            <Button 
                                className="flex-1 h-14 rounded-xl bg-green-600 hover:bg-green-700 font-black text-[10px] uppercase tracking-widest gap-2"
                                onClick={doFinishRide}
                                disabled={isActionLoading}
                            >
                                {isActionLoading ? <Loader2 className="animate-spin" size={16} /> : <CheckCircle2 size={16} />}
                                Cash Collected
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Wallet Insufficient / Payment QR Dialog */}
            <Dialog open={showPaymentRequired} onOpenChange={setShowPaymentRequired}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-0 border-none shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-4">
                            <Wallet size={28} />
                        </div>
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter">Settlement Required</DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            Passenger wallet has insufficient balance. Share this link to complete payment.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-8 space-y-6">
                        <div className="bg-secondary/20 p-6 rounded-[1.5rem] border border-border/50 text-center">
                            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-60">Outstanding Fare</span>
                            <h3 className="text-4xl font-black tracking-tighter text-foreground mt-2">₣ {(ride.fare || 0).toLocaleString()}</h3>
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
                                Passenger scans this to pay via EataPay or Mobile Money.
                            </p>
                        </div>
                        <div className="flex gap-3">
                            <Button 
                                variant="outline" 
                                className="flex-1 h-14 rounded-xl font-black text-[10px] uppercase tracking-widest gap-2" 
                                onClick={() => navigator.clipboard.writeText(settlementUrl).then(() => toast({ title: "Link Copied" }))}
                            >
                                <Share size={16} /> Copy Link
                            </Button>
                            <Button 
                                className="flex-1 h-14 rounded-xl bg-primary hover:bg-red-600 font-black text-[10px] uppercase tracking-widest" 
                                onClick={() => setShowPaymentRequired(false)}
                            >
                                Done
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Ride Cancelled Dialog */}
            <Dialog open={showCancelledDialog} onOpenChange={() => {}}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-0 border-none shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain" onPointerDownOutside={(e) => e.preventDefault()}>
                    <DialogHeader className="p-8 bg-destructive/10 border-b border-destructive/10">
                        <div className="size-14 rounded-2xl bg-destructive/10 flex items-center justify-center text-destructive mb-4">
                            <AlertTriangle size={28} />
                        </div>
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter text-destructive">Ride Cancelled</DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            This ride has been cancelled by the passenger or system.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-8 space-y-6">
                        <p className="text-sm text-center text-muted-foreground font-medium leading-relaxed">
                            Your status will be reset to <strong>Available</strong> and you'll be returned to the dispatch hub to receive new missions.
                        </p>
                        <Button 
                            className="w-full h-14 rounded-xl bg-primary hover:bg-red-600 font-black text-[10px] uppercase tracking-widest"
                            onClick={handleCancelledAck}
                            disabled={isActionLoading}
                        >
                            {isActionLoading ? <Loader2 className="animate-spin mr-2" size={16} /> : null}
                            Return to Dashboard
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default function DriverRidePage() {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';

    const { isLoaded, loadError } = useGoogleMaps();

    if (!isKeyValid) {
        return <DriverRideTerminalContent />;
    }

    if (loadError) return (
        <div className="flex h-screen items-center justify-center text-muted-foreground text-sm font-black uppercase tracking-widest bg-[#070707]">
            Maps Unavailable
        </div>
    );
    if (!isLoaded) return <LoadingSpinner />;

    return (
        <Suspense fallback={<LoadingSpinner />}>
            <DriverRideTerminalContent />
        </Suspense>
    );
}
