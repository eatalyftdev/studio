'use client';

/**
 * @fileOverview Refined Horizon Parcel Tracking Terminal.
 * Featuring real-time mission synchronization and dynamic ETA calculation.
 * Enhanced with a centered Search Modal and immersive logistics aesthetics.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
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
    Truck,
    Map as MapIcon,
    ShieldAlert,
    Box,
    Package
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
import { useLoadScript } from '@react-google-maps/api';
import { format } from 'date-fns';
import { LiveRouteMap } from '@/components/live-route-map';
import { useLivePartnerLocation } from '@/hooks/use-live-partner-location';

type Parcel = {
    id: string;
    trackingId: string;
    userId: string;
    agentId?: string;
    pickupLocation: string;
    dropoffLocation: string;
    pickupCoords?: { lat: number; lng: number };
    dropoffCoords?: { lat: number; lng: number };
    status: string;
    chatId?: string;
    price: number;
    itemName?: string;
    createdAt: any;
    // Live route metadata persisted at booking time.
    routeDistanceMeters?: number;
    routeDurationSeconds?: number;
    routePolyline?: string;
};

type Agent = {
    id: string;
    firstName: string;
    lastName: string;
    rating: number;
    photoUrl?: string;
    phoneNumber?: string;
    isVerified?: boolean;
    currentLocation?: { latitude: number; longitude: number };
};

const darkMapStyle = [
    { elementType: 'geometry', stylers: [{ color: '#120505' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#120505' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#d1c1c0' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#341818' }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#2a1212' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a0303' }] },
];

// `geometry` is required so <LiveRouteMap /> can decode the stored polyline.
const libraries: ('places' | 'geometry')[] = ['places', 'geometry'];

export default function ParcelStatusPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const params = useParams();
    const parcelId = params.parcelId as string;
    const firestore = useFirestore();
    const { toast } = useToast();

    const [parcel, setParcel] = useState<Parcel | null>(null);
    const [agent, setAgent] = useState<Agent | null>(null);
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

    // ── Live agent GPS via the WebSocket Engine. Falls back to Firestore's
    //    `agents/{id}.currentLocation` when the socket is in fallback mode.
    const livePartner = useLivePartnerLocation(agent?.id ?? parcel?.agentId ?? null);
    const partnerPosition = useMemo(() => {
        if (livePartner.position) return livePartner.position;
        if (agent?.currentLocation) {
            return {
                lat: agent.currentLocation.latitude,
                lng: agent.currentLocation.longitude,
                timestamp: Date.now(),
            };
        }
        return null;
    }, [livePartner.position, agent?.currentLocation]);

    const arrivalTime = useMemo(() => {
        if (!routeInfo.durationValue) return format(new Date(), 'p');
        return format(new Date(Date.now() + routeInfo.durationValue * 1000), 'p');
    }, [routeInfo.durationValue]);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
        
        if (!user || !firestore || !parcelId) return;

        const parcelRef = doc(firestore, 'parcels', parcelId);
        
        const unsubscribe = onSnapshot(parcelRef, async (parcelSnap) => {
            if (parcelSnap.exists()) {
                const parcelData = { ...(parcelSnap.data() as Omit<Parcel, 'id'>), id: parcelSnap.id };
                setParcel(parcelData);

                if (parcelData.status === 'cancelled') {
                    router.push(`/canceled/parcel/${parcelId}`);
                    return;
                }
                if (parcelData.status === 'delivered') {
                    router.push(`/parcel/${parcelId}/complete`);
                    return;
                }

                if (parcelData.status === 'requested' && parcelData.createdAt) {
                    const createdDate = parcelData.createdAt.toDate ? parcelData.createdAt.toDate() : new Date(parcelData.createdAt.seconds * 1000);
                    const elapsed = (Date.now() - createdDate.getTime()) / 1000;
                    if (elapsed >= 90) {
                        setHasTimedOut(true);
                    }
                }

                if (parcelData.agentId && (!agent || agent.id !== parcelData.agentId)) {
                    onSnapshot(doc(firestore, 'agents', parcelData.agentId), (aSnap) => {
                        if (aSnap.exists()) {
                            setAgent({ ...(aSnap.data() as Omit<Agent, 'id'>), id: aSnap.id });
                        }
                    });
                } else if (!parcelData.agentId) {
                    setAgent(null);
                }
                setIsLoading(false);
            } else {
                router.replace('/user/dashboard');
            }
        }, () => setIsLoading(false));

        return () => unsubscribe();
    }, [user, firestore, parcelId, router]);

    useEffect(() => {
        if (parcel?.status === 'requested' && !hasTimedOut) {
            const timer = setTimeout(() => {
                setHasTimedOut(true);
            }, 90000);
            return () => clearTimeout(timer);
        }
    }, [parcel?.status, hasTimedOut]);

    const handleCancel = async () => {
        if (!parcel) return;
        setIsCancelling(true);
        try {
            const result = await cancelMissionAndRefund({ missionId: parcel.id, missionType: 'Parcel' });
            if (result.success) {
                toast({ title: "Manifest Terminated", description: "Funds returned to vault node.", variant: "success" });
                router.push(`/canceled/parcel/${parcel.id}`);
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Protocol Failure", description: e.message });
        } finally {
            setIsCancelling(false);
        }
    };

    const handleForwardToWhatsApp = async () => {
        if (!parcel) return;
        
        try {
            await updateMissionStatusAction('parcel', parcel.id, 'whatsapp');
            const supportNumber = "237676998732";
            const message = `RE-SYNC REQUEST: Logistics Manual Matching
            
MANIFEST:
Parcel ID: #${parcel.trackingId.toUpperCase()}
Item: ${parcel.itemName || 'Standard Asset'}
Pickup Hub: ${parcel.pickupLocation}
Target Node: ${parcel.dropoffLocation}
Verified Fee: ₣${parcel.price.toLocaleString()}
Status: ${parcel.status.toUpperCase()}

Protocol: Manual Pilot Synchronization Required. 
Please synchronize a logistics pilot to this manifest immediately.`;

            const waLink = `https://wa.me/${supportNumber}?text=${encodeURIComponent(message)}`;
            window.open(waLink, '_blank');
            toast({ title: "Protocol Forwarded", description: "Logistics intelligence dispatched to support proxy.", variant: "success" });
            router.push('/user/dashboard');
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Forwarding Error", description: e.message });
        }
    };

    if (isUserLoading || isLoading || !isLoaded) return <LoadingSpinner />;
    if (!parcel) return null;

    const isSearching = !agent || parcel.status === 'requested' || parcel.status === 'whatsapp';

    return (
        <div className="flex h-screen w-full overflow-hidden bg-background text-foreground font-body transition-colors duration-700 antialiased flex-col relative">
            
            {/* Top Navigation */}
            <header className="absolute top-4 left-4 right-4 z-50 flex items-center justify-between pointer-events-none">
                <Button variant="ghost" size="sm" className="pointer-events-auto rounded-xl bg-background/80 dark:bg-surface/80 backdrop-blur-md border border-white/5 shadow-xl px-3 h-10 flex items-center gap-2 active:scale-95 transition-all" onClick={() => router.push('/user/dashboard')}>
                    <ArrowLeft size={16} />
                    <span className="text-[11px] font-black uppercase tracking-widest hidden sm:inline">Abort Hub</span>
                </Button>
                
                <div className="flex flex-col items-center pointer-events-auto bg-background/80 dark:bg-surface/80 backdrop-blur-md px-4 py-1.5 rounded-2xl border border-white/5 shadow-xl">
                    <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">
                        {isSearching ? 'Synchronizing Pilots' : 'Logistics Pilot Sync'}
                    </span>
                    <h2 className="text-[10px] font-black uppercase tracking-widest mt-0.5 text-black dark:text-white">#{parcel.trackingId}</h2>
                </div>

                <Button variant="ghost" size="icon" className="pointer-events-auto rounded-xl bg-background/80 dark:bg-surface/80 backdrop-blur-md border border-white/5 shadow-xl size-10 active:scale-95 transition-all">
                    <Share size={16} />
                </Button>
            </header>

            {/* Immersive Map Engine — live polyline + socket-driven agent marker */}
            <div className="flex-1 relative z-0">
                <LiveRouteMap
                    pickup={parcel.pickupCoords ?? null}
                    dropoff={parcel.dropoffCoords ?? null}
                    routePolyline={parcel.routePolyline}
                    routeDistanceMeters={parcel.routeDistanceMeters}
                    routeDurationSeconds={parcel.routeDurationSeconds}
                    partnerPosition={partnerPosition}
                    partnerTrail={livePartner.trail}
                    darkStyle={darkMapStyle as google.maps.MapTypeStyle[]}
                    onRouteInfo={handleRouteInfo}
                />
                <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-transparent to-background/40 pointer-events-none"></div>
                {livePartner.isLive && (
                    <div className="absolute top-20 right-4 z-30 pointer-events-none flex items-center gap-1.5 bg-emerald-500/95 text-white px-2.5 py-1 rounded-full shadow-lg shadow-emerald-500/30 text-[10px] font-black uppercase tracking-widest">
                        <span className="size-1.5 rounded-full bg-white animate-pulse" />
                        Live
                    </div>
                )}
            </div>

            {/* Tactical Search Modal Overlay */}
            {isSearching && (
                <div className="absolute inset-0 z-40 bg-black/40 backdrop-blur-sm flex items-center justify-center p-6 transition-all duration-700">
                    <div className="bg-background/95 dark:bg-[#0a0303]/95 rounded-[3rem] p-8 w-full max-w-sm border border-white/5 shadow-[0_0_80px_rgba(0,0,0,0.6)] flex flex-col items-center gap-8 relative overflow-hidden animate-in zoom-in-95 duration-500">
                        {/* Status Pulse */}
                        <div className="relative size-32 mb-2">
                            <div className={cn("absolute inset-0 rounded-full border-2 border-primary/20 animate-ping", parcel.status === 'whatsapp' && "border-green-500/20")}></div>
                            <div className={cn("absolute inset-4 rounded-full border-2 border-primary/40 animate-ping [animation-delay:0.5s]", parcel.status === 'whatsapp' && "border-green-500/40")}></div>
                            <div className="absolute inset-0 flex items-center justify-center">
                                <div className={cn(
                                    "size-16 rounded-2xl flex items-center justify-center shadow-2xl relative overflow-hidden transition-colors duration-700",
                                    parcel.status === 'whatsapp' ? "bg-green-500 shadow-green-500/30" : "bg-primary shadow-primary/30"
                                )}>
                                    {parcel.status === 'whatsapp' ? <MessageCircle className="text-white size-8" /> : <Loader2 className="text-white size-8 animate-spin" />}
                                </div>
                            </div>
                        </div>

                        {hasTimedOut && parcel.status === 'requested' ? (
                            <div className="text-center space-y-6 w-full animate-in slide-in-from-bottom-4 duration-700">
                                <div className="space-y-1">
                                    <h3 className="text-xl font-black uppercase tracking-tighter text-black dark:text-white">Pilot Grid Latency</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed opacity-60">
                                        No logistics pilot found in this corridor. Coordinate manually via WhatsApp?
                                    </p>
                                </div>
                                <Button 
                                    onClick={handleForwardToWhatsApp}
                                    className="w-full h-14 bg-green-600 hover:bg-green-700 text-white font-black rounded-2xl flex items-center justify-between px-6 shadow-xl shadow-green-600/20 active:scale-95 transition-all group"
                                >
                                    <div className="flex flex-col items-start leading-none">
                                        <span className="text-[8px] font-black text-white/60 uppercase tracking-widest mb-1">Logistics Hub</span>
                                        <span className="text-sm uppercase tracking-widest">Book via WhatsApp</span>
                                    </div>
                                    <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                                </Button>
                            </div>
                        ) : (
                            <div className="text-center space-y-2">
                                <h3 className="text-xl font-black uppercase tracking-tighter text-black dark:text-white">
                                    {parcel.status === 'whatsapp' ? 'Human Logistics' : 'Syncing Grid'}
                                </h3>
                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed opacity-60 max-w-[200px] mx-auto">
                                    {parcel.status === 'whatsapp' 
                                        ? 'Logistics administrative pilots are synchronizing your manifest.' 
                                        : 'Ranking and connecting the nearest logistics pilots to your hub...'}
                                </p>
                            </div>
                        )}

                        <div className="w-full bg-surface-container-low rounded-2xl p-4 border border-white/5 space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-[9px] font-black text-muted-foreground uppercase opacity-60">Manifest Item</span>
                                <span className="text-[9px] font-black uppercase tracking-widest truncate max-w-[150px] text-black dark:text-white">{parcel.itemName || 'Standard Asset'}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-[9px] font-black text-muted-foreground uppercase opacity-60">Final Fee</span>
                                <span className="text-sm font-black text-primary tracking-tighter">₣{(parcel.price || 0).toLocaleString()}</span>
                            </div>
                        </div>

                        <Button onClick={handleCancel} disabled={isCancelling} variant="ghost" className="text-[10px] font-black uppercase tracking-widest text-on-surface/40 hover:text-destructive transition-colors">
                            {isCancelling ? 'Terminating...' : 'Abort Manifest'}
                        </Button>
                    </div>
                </div>
            )}

            {/* Pilot Information Drawer */}
            {!isSearching && agent && (
                <div className="relative z-30 bg-background/95 dark:bg-[#0a0303]/95 backdrop-blur-2xl border-t border-white/5 rounded-t-[2.5rem] shadow-[0_-20px_60px_rgba(0,0,0,0.4)] flex flex-col transition-all duration-700 animate-in slide-in-from-bottom-20">
                    <div className="w-12 h-1 bg-white/10 rounded-full mx-auto mt-4 shrink-0"></div>
                    
                    <div className="p-6 space-y-6">
                        {/* Arrival HUD */}
                        <div className="flex items-center justify-between bg-surface-container-highest/30 rounded-3xl p-5 border border-white/5">
                            <div className="space-y-1">
                                <span className="text-[9px] font-black text-primary uppercase tracking-[0.2em] block mb-1">Estimated Synchronization</span>
                                <div className="flex items-baseline gap-2">
                                    <h2 className="text-3xl font-black tracking-tighter text-black dark:text-white">{routeInfo.duration || '...'}</h2>
                                    <span className="text-xs font-black text-muted-foreground uppercase opacity-60">{arrivalTime}</span>
                                </div>
                            </div>
                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                                <Clock size={24} />
                            </div>
                        </div>

                        {/* Pilot Node */}
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4 text-left">
                                <div className="relative">
                                    <Avatar className="size-16 border-2 border-primary/30 p-0.5 rounded-2xl">
                                        <AvatarImage src={agent.photoUrl} className="object-cover" />
                                        <AvatarFallback className="font-black bg-surface text-primary uppercase">{agent.firstName[0]}</AvatarFallback>
                                    </Avatar>
                                    {agent.isVerified && (
                                        <div className="absolute -bottom-1 -right-1 bg-primary text-white rounded-full size-6 flex items-center justify-center border-2 border-background shadow-lg">
                                            <ShieldCheck size={12} />
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <h3 className="text-lg font-black uppercase tracking-tighter text-black dark:text-white leading-none">{agent.firstName} {agent.lastName[0]}.</h3>
                                    <div className="flex items-center gap-2 mt-2">
                                        <Badge variant="outline" className="border-amber-500/30 text-amber-500 bg-amber-500/5 text-[8px] h-4 flex gap-1 items-center px-1.5 font-black">
                                            <Star size={8} className="fill-current" /> {agent.rating?.toFixed(1) || '5.0'}
                                        </Badge>
                                        <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Verified Logistics Pilot</span>
                                    </div>
                                    <p className="text-[8px] font-mono text-muted-foreground uppercase mt-1 opacity-40">Status: {parcel.status.replace('_', ' ').toUpperCase()}</p>
                                </div>
                            </div>
                            <Badge variant="outline" className="border-primary/20 text-primary bg-primary/5 font-black uppercase text-[8px] px-2 py-0.5">
                                Pilot Synced
                            </Badge>
                        </div>

                        {/* Comms Proxy */}
                        <div className="grid grid-cols-2 gap-3">
                            {parcel.chatId ? (
                                <Button variant="outline" className="h-14 rounded-2xl border-white/5 bg-surface-container-low hover:bg-surface flex items-center gap-3 active:scale-95 transition-all text-left" asChild>
                                    <Link href={`/chat/${parcel.chatId}`}>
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
                                <a href={`tel:${agent.phoneNumber || ''}`}>
                                    <Phone size={18} />
                                    <span className="text-[10px] font-black uppercase tracking-widest font-black">Direct Proxy</span>
                                </a>
                            </Button>
                        </div>

                        {/* Bottom Actions */}
                        <div className="pt-2 flex flex-col gap-3">
                            <Button onClick={handleCancel} disabled={isCancelling} variant="ghost" className="w-full text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/40 hover:text-destructive hover:bg-transparent transition-colors h-auto p-0">
                                {isCancelling ? 'Aborting Manifest...' : 'Abort Logistics Manifest'}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Hub Glow */}
            <div className="fixed bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background via-background/40 to-transparent pointer-events-none z-10"></div>
        </div>
    );
}