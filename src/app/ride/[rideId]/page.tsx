'use client';

/**
 * @fileOverview Refined Horizon Mobility Tracking Terminal.
 * Featuring real-time mission synchronization and dynamic ETA calculation.
 * Enhanced with a centered Search Modal and WhatsApp fallback.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useDoc, useFirestore } from '@/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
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
    ShieldAlert,
    Smartphone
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
import EatalyftCarLoader from '@/components/eatalyft-car-loader';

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
    { elementType: 'geometry', stylers: [{ color: '#120505' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#120505' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#d1c1c0' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#341818' }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#2a1212' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a0303' }] },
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
        styles: darkMapStyle,
    }), []);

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

                if (rideData.status === 'cancelled') {
                    router.push(`/canceled/ride/${rideId}`);
                    return;
                }
                if (rideData.status === 'completed') {
                    router.push(`/ride/${rideId}/complete`);
                    return;
                }

                if (rideData.status === 'searching' && rideData.createdAt) {
                    const createdDate = rideData.createdAt.toDate ? rideData.createdAt.toDate() : new Date(rideData.createdAt.seconds * 1000);
                    const elapsed = (Date.now() - createdDate.getTime()) / 1000;
                    if (elapsed >= 60) { // 1 minute search window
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
            }, 60000); // 1 minute search window
            return () => clearTimeout(timer);
        }
    }, [ride?.status, hasTimedOut]);

    const handleCancel = async () => {
        if (!ride) return;
        setIsCancelling(true);
        try {
            const result = await cancelMissionAndRefund({ missionId: ride.id, missionType: 'Ride' });
            if (result.success) {
                toast({ title: "Mission Terminated", description: "Funds returned to wallet node.", variant: "success" });
                router.push(`/canceled/ride/${ride.id}`);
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
            const message = `RE-SYNC REQUEST: Manual Matching Protocol
            
MISSION MANIFEST:
Ride ID: ${(ride as any).publicId || `#${ride.id.substring(0, 12).toUpperCase()}`}
User node: ${ride.userId}
Pickup Hub: ${ride.pickupAddress}
Drop-off Node: ${ride.dropoffAddress}
Verified Fare: ₣${ride.fare.toLocaleString()}
Status: ${ride.status.toUpperCase()}

Protocol: Manual Pilot Synchronization Required. 
Please synchronize a pilot to this node immediately.`;

            const waLink = `https://wa.me/${supportNumber}?text=${encodeURIComponent(message)}`;
            window.open(waLink, '_blank');
            toast({ title: "Protocol Forwarded", description: "Mission intelligence dispatched to support proxy.", variant: "success" });
            router.push('/dashboard');
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Forwarding Error", description: e.message });
        }
    };

    if (isUserLoading || isLoading || !isLoaded) return <LoadingSpinner />;
    if (!ride) return null;

    const isSearching = !driver || ride.status === 'searching' || ride.status === 'whatsapp';

    return (
        <div className="flex h-screen w-full overflow-hidden bg-background text-foreground font-body transition-colors duration-700 antialiased flex-col relative">
            
            {/* Top Navigation */}
            <header className="absolute top-4 left-4 right-4 z-50 flex items-center justify-between pointer-events-none">
                <Button variant="ghost" size="sm" className="pointer-events-auto rounded-xl bg-background/80 dark:bg-surface/80 backdrop-blur-md border border-white/5 shadow-xl px-3 h-10 flex items-center gap-2 active:scale-95 transition-all" onClick={() => router.push('/dashboard')}>
                    <ArrowLeft size={16} />
                    <span className="text-[11px] font-black uppercase tracking-widest hidden sm:inline">Abort Tracking</span>
                </Button>
                
                <div className="flex flex-col items-center pointer-events-auto bg-background/80 dark:bg-surface/80 backdrop-blur-md px-4 py-1.5 rounded-2xl border border-white/5 shadow-xl">
                    <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">
                        {isSearching ? 'Synchronizing Cluster' : 'Pilot Synchronized'}
                    </span>
                    <h2 className="text-[10px] font-black uppercase tracking-widest mt-0.5 text-black dark:text-white">{(ride as any).publicId || `#${ride.id.substring(0,8)}`}</h2>
                </div>

                <Button variant="ghost" size="icon" className="pointer-events-auto rounded-xl bg-background/80 dark:bg-surface/80 backdrop-blur-md border border-white/5 shadow-xl size-10 active:scale-95 transition-all">
                    <Share size={16} />
                </Button>
            </header>

            {/* Immersive Map Engine */}
            <div className="flex-1 relative z-0">
                <RideTrackingMap ride={ride} driver={driver} isDark={isDark} onRouteInfo={handleRouteInfo} />
                <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-transparent to-background/40 pointer-events-none"></div>
            </div>

            {/* Tactical Search Modal Overlay */}
            {isSearching && (
                <div className="absolute inset-0 z-40 bg-black/40 backdrop-blur-sm flex items-center justify-center p-6 transition-all duration-700">
                    <div className="bg-background/95 dark:bg-[#0a0303]/95 rounded-[3rem] p-8 w-full max-w-sm border border-white/5 shadow-[0_0_80px_rgba(0,0,0,0.6)] flex flex-col items-center gap-6 relative overflow-hidden animate-in zoom-in-95 duration-500">
                        {/* Animated EataLyft Car — driver matching visual */}
                        {ride.status === 'whatsapp' ? (
                            <div className="relative size-32 mb-2">
                                <div className="absolute inset-0 rounded-full border-2 border-green-500/20 animate-ping"></div>
                                <div className="absolute inset-4 rounded-full border-2 border-green-500/40 animate-ping [animation-delay:0.5s]"></div>
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <div className="size-16 rounded-2xl flex items-center justify-center shadow-2xl bg-green-500 shadow-green-500/30">
                                        <MessageCircle className="text-white size-8" />
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="w-full -mb-2">
                                <EatalyftCarLoader size={150} label="Locating nearest pilot" />
                            </div>
                        )}

                        {hasTimedOut && ride.status === 'searching' ? (
                            <div className="text-center space-y-6 w-full animate-in slide-in-from-bottom-4 duration-700">
                                <div className="space-y-2">
                                    <h3 className="text-xl font-black uppercase tracking-tighter text-black dark:text-white">No Drivers Available</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed opacity-70">
                                        No drivers in the system right now. Coordinate manually via WhatsApp instead?
                                    </p>
                                </div>
                                <Button 
                                    onClick={handleForwardToWhatsApp}
                                    className="w-full h-14 bg-green-600 hover:bg-green-700 text-white font-black rounded-2xl flex items-center justify-between px-6 shadow-xl shadow-green-600/20 active:scale-95 transition-all group"
                                >
                                    <div className="flex flex-col items-start leading-none">
                                        <span className="text-[8px] font-black text-white/60 uppercase tracking-widest mb-1">Human Hub</span>
                                        <span className="text-sm uppercase tracking-widest">Book via WhatsApp</span>
                                    </div>
                                    <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                                </Button>
                            </div>
                        ) : (
                            <div className="text-center space-y-2">
                                <h3 className="text-xl font-black uppercase tracking-tighter text-black dark:text-white">
                                    {ride.status === 'whatsapp' ? 'Human Coordination' : 'Connecting Protocol'}
                                </h3>
                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed opacity-60 max-w-[200px] mx-auto">
                                    {ride.status === 'whatsapp' 
                                        ? 'Our administrative pilots are synchronizing your mission manually.' 
                                        : 'Ranking and connecting the nearest available pilots to your node...'}
                                </p>
                            </div>
                        )}

                        <div className="w-full bg-surface-container-low rounded-2xl p-4 border border-white/5 space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-[9px] font-black text-muted-foreground uppercase opacity-60">Fare Node</span>
                                <span className="text-sm font-black text-primary tracking-tighter">₣{(ride.fare || 0).toLocaleString()}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-[9px] font-black text-muted-foreground uppercase opacity-60">Destination</span>
                                <span className="text-[9px] font-black uppercase tracking-widest truncate max-w-[150px] text-black dark:text-white">{ride.dropoffAddress}</span>
                            </div>
                        </div>

                        <Button onClick={handleCancel} disabled={isCancelling} variant="ghost" className="text-[10px] font-black uppercase tracking-widest text-on-surface/40 hover:text-destructive transition-colors">
                            {isCancelling ? 'Terminating...' : 'Abort Mission'}
                        </Button>
                    </div>
                </div>
            )}

            {/* Pilot Information Drawer (Visible when Driver Matched) */}
            {!isSearching && driver && (
                <div className="relative z-30 bg-background/95 dark:bg-[#0a0303]/95 backdrop-blur-2xl border-t border-white/5 rounded-t-[2.5rem] shadow-[0_-20px_60px_rgba(0,0,0,0.4)] flex flex-col transition-all duration-700 animate-in slide-in-from-bottom-20">
                    <div className="w-12 h-1 bg-white/10 rounded-full mx-auto mt-4 shrink-0"></div>
                    
                    <div className="p-6 space-y-6">
                        {/* Arrival HUD */}
                        <div className="flex items-center justify-between bg-surface-container-highest/30 rounded-3xl p-5 border border-white/5">
                            <div className="space-y-1">
                                <span className="text-[9px] font-black text-primary uppercase tracking-[0.2em] block mb-1">Estimated Arrival</span>
                                <div className="flex items-baseline gap-2">
                                    <h2 className="text-3xl font-black tracking-tighter text-black dark:text-white">{routeInfo.duration || '...'}</h2>
                                    <span className="text-xs font-black text-muted-foreground uppercase opacity-60">{arrivalTime}</span>
                                </div>
                            </div>
                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                                <Clock size={24} />
                            </div>
                        </div>

                        {/* Pilot & Vehicle Node */}
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <div className="relative">
                                    <Avatar className="size-16 border-2 border-primary/30 p-0.5 rounded-2xl">
                                        <AvatarImage src={driver.photoUrl} className="object-cover" />
                                        <AvatarFallback className="font-black bg-surface text-primary uppercase">{driver.firstName[0]}</AvatarFallback>
                                    </Avatar>
                                    {driver.isVerified && (
                                        <div className="absolute -bottom-1 -right-1 bg-primary text-white rounded-full size-6 flex items-center justify-center border-2 border-background shadow-lg">
                                            <ShieldCheck size={12} />
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <h3 className="text-lg font-black uppercase tracking-tighter text-black dark:text-white leading-none">{driver.firstName} {driver.lastName[0]}.</h3>
                                    <div className="flex items-center gap-2 mt-2">
                                        <Badge variant="outline" className="border-amber-500/30 text-amber-500 bg-amber-500/5 text-[8px] h-4 flex gap-1 items-center px-1.5 font-black">
                                            <Star size={8} className="fill-current" /> {driver.rating}
                                        </Badge>
                                        <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">{driver.vehicleDetails.color} {driver.vehicleDetails.model}</span>
                                    </div>
                                    <p className="text-[8px] font-mono text-muted-foreground uppercase mt-1 opacity-40">{driver.vehicleDetails.licensePlate}</p>
                                </div>
                            </div>
                            <Badge variant="outline" className="border-primary/20 text-primary bg-primary/5 font-black uppercase text-[8px] px-2 py-0.5">
                                Pilot Matched
                            </Badge>
                        </div>

                        {/* Comms Proxy */}
                        <div className="grid grid-cols-2 gap-3">
                            {ride.chatId ? (
                                <Button variant="outline" className="h-14 rounded-2xl border-white/5 bg-surface-container-low hover:bg-surface flex items-center gap-3 active:scale-95 transition-all" asChild>
                                    <Link href={`/chat/${ride.chatId}`}>
                                        <MessageSquare size={18} className="text-primary" />
                                        <span className="text-[10px] font-black uppercase tracking-widest text-black dark:text-white">Secure Chat</span>
                                    </Link>
                                </Button>
                            ) : (
                                <Button disabled variant="outline" className="h-14 rounded-2xl border-white/5 bg-surface-container-low opacity-40 flex items-center gap-3">
                                    <Loader2 size={18} className="animate-spin text-primary" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Syncing Hub</span>
                                </Button>
                            )}
                            <Button className="h-14 rounded-2xl bg-primary text-white shadow-lg shadow-primary/20 flex items-center gap-3 active:scale-95 transition-all" asChild>
                                <a href={`tel:${driver.phoneNumber || ''}`}>
                                    <Phone size={18} />
                                    <span className="text-[10px] font-black uppercase tracking-widest font-black">Direct Proxy</span>
                                </a>
                            </Button>
                        </div>

                        {/* Bottom Actions */}
                        <div className="pt-2 flex flex-col gap-3">
                            <Button onClick={handleCancel} disabled={isCancelling} variant="ghost" className="w-full text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/40 hover:text-destructive hover:bg-transparent transition-colors h-auto p-0">
                                {isCancelling ? 'Aborting Mission...' : 'Abort Mobility Mission'}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Environment Glow */}
            <div className="fixed bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background via-background/40 to-transparent pointer-events-none z-10"></div>
        </div>
    );
}
