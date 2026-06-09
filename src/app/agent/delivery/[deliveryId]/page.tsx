'use client';

/**
 * @fileOverview Redefined Agent Delivery Terminal.
 * Optimized mission command featuring fluid scroll geometry,
 * high-fidelity manifest details, and hardened Admin SDK settlement.
 */

import React, { useState, useEffect, useMemo, useRef, useCallback, Suspense } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { useMissionChat } from '@/hooks/use-mission-chat';
import { useUser, useFirestore } from '@/firebase';
import { useBackgroundLocation } from '@/hooks/use-background-location';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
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
    Package,
    Sun,
    Moon,
    Plus,
    Minus,
    LocateFixed,
    Utensils,
    Wallet,
    QrCode,
    CreditCard
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { GoogleMap, DirectionsRenderer } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { format } from 'date-fns';
import { useAgentActions } from '@/hooks/use-agent-actions';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

type Delivery = {
    id: string;
    userId: string;
    agentId: string;
    pickupLocation: string;
    dropoffLocation: string;
    status: string;
    chatId?: string;
    price: number;
    totalAmount?: number;
    orderType: 'parcel' | 'food';
    pickupCoords?: { lat: number, lng: number };
    dropoffCoords?: { lat: number, lng: number };
    items?: { name: string; quantity: number; price: number }[];
    paymentStatus?: string;
    paymentMethod?: string;
};

type DeliveryUser = {
    id: string;
    firstName: string;
    lastName: string;
    rating?: number; 
    photoURL?: string;
    phoneNumber?: string;
};

const mapContainerStyle = { width: '100%', height: '100%' };
const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
];

function DeliveryLiveMap({ delivery, agent, isDark, onRouteInfo }: { 
    delivery: Delivery, 
    agent: any, 
    isDark: boolean,
    onRouteInfo: (info: { distance: string, duration: string }) => void 
}) {
    const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
    const mapRef = useRef<google.maps.Map | null>(null);

    const mapOptions = useMemo(() => ({
        disableDefaultUI: true,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID',
        zoomControl: false,
        styles: isDark ? darkMapStyle : [],
    }), [isDark]);

    useEffect(() => {
        if (!window.google || !delivery.pickupCoords || !delivery.dropoffCoords) return;
        const svc = new google.maps.DirectionsService();
        svc.route({
            origin: delivery.pickupCoords,
            destination: delivery.dropoffCoords,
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
                    bounds.extend(delivery.pickupCoords!);
                    bounds.extend(delivery.dropoffCoords!);
                    if (agent?.location) {
                        bounds.extend({ lat: agent.location.latitude, lng: agent.location.longitude });
                    }
                    mapRef.current.fitBounds(bounds, 100);
                }
            }
        });
    }, [delivery.pickupCoords, delivery.dropoffCoords, agent?.location, onRouteInfo]);

    return (
        <GoogleMap 
            onLoad={(m) => { mapRef.current = m; }}
            mapContainerStyle={mapContainerStyle} 
            center={delivery.pickupCoords || { lat: 4.04, lng: 9.7 }} 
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
            {agent?.location && (
                <AdvancedMarker 
                    position={{ lat: agent.location.latitude, lng: agent.location.longitude }} 
                    icon={{ 
                        url: '/car-icon.svg', 
                        scaledSize: new window.google.maps.Size(40, 40), 
                        anchor: new window.google.maps.Point(20, 20) 
                    }} 
                />
            )}
            {delivery.pickupCoords && (
                <AdvancedMarker 
                    position={delivery.pickupCoords} 
                    icon={{ url: '/home-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }}
                />
            )}
            {delivery.dropoffCoords && (
                <AdvancedMarker 
                    position={delivery.dropoffCoords} 
                    icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(40, 40), anchor: new window.google.maps.Point(20, 40) }} 
                />
            )}
        </GoogleMap>
    );
}

function DeliveryTerminalContent() {
    const { user: agentUser, isUserLoading } = useUser();
    const router = useRouter();
    const params = useParams();
    const searchParams = useSearchParams();
    const deliveryId = params.deliveryId as string;
    const firestore = useFirestore();
    const { toast } = useToast();
    const { updateMissionStatus, isActionLoading } = useAgentActions();

    useBackgroundLocation({
        enabled: !!agentUser?.uid,
        userId: agentUser?.uid || '',
        role: 'agent',
        minDistanceMetres: 8,
        maxIntervalMs: 4000,
    });

    const [delivery, setDelivery] = useState<Delivery | null>(null);
    const [deliveryUser, setDeliveryUser] = useState<DeliveryUser | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const missionType = delivery?.orderType === 'food' ? 'food' : 'parcel';
    const { chatId: resolvedChatId, isCreating: isChatCreating, openChat } = useMissionChat({
        missionType,
        missionId: delivery?.id,
        myUid: agentUser?.uid,
        otherPartyUid: delivery?.userId,
        existingChatId: delivery?.chatId,
    });
    const [isDark, setIsDark] = useState(false);
    const [routeInfo, setRouteInfo] = useState({ distance: '', duration: '' });
    const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);

    const { isLoaded, loadError } = useGoogleMaps();

    const handleRouteInfo = useCallback((info: { distance: string, duration: string }) => {
        setRouteInfo(info);
    }, []);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
    }, []);

    const toggleTheme = () => {
        const newTheme = !isDark ? 'dark' : 'light';
        setIsDark(!isDark);
        localStorage.setItem('theme', newTheme);
        if (newTheme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    useEffect(() => {
        if (!agentUser || !firestore || !deliveryId) return;

        const type = searchParams.get('type');
        const initialCollection = type === 'food' ? 'food_orders' : 'parcels';
        const deliveryRef = doc(firestore, initialCollection, deliveryId);
        
        const unsubscribe = onSnapshot(deliveryRef, async (deliverySnap) => {
            if (deliverySnap.exists()) {
                const deliveryData = { ...(deliverySnap.data() as Omit<Delivery, 'id'>), id: deliverySnap.id, orderType: (type || 'parcel') as 'food' | 'parcel' };
                setDelivery(deliveryData);

                if (deliveryData.userId) {
                    const userRef = doc(firestore, 'users', deliveryData.userId);
                    const userSnap = await getDoc(userRef);
                    if (userSnap.exists()) {
                        setDeliveryUser(userSnap.data() as DeliveryUser);
                    }
                }
                setIsLoading(false);
            } else {
                const otherCol = initialCollection === 'parcels' ? 'food_orders' : 'parcels';
                const otherRef = doc(firestore, otherCol, deliveryId);
                const otherSnap = await getDoc(otherRef);
                if (otherSnap.exists()) {
                    const otherData = { id: otherSnap.id, orderType: otherCol === 'food_orders' ? 'food' : 'parcel', ...(otherSnap.data() as any) };
                    setDelivery(otherData);
                    setIsLoading(false);
                } else {
                    setIsLoading(false);
                }
            }
        });

        return () => unsubscribe();
    }, [agentUser, firestore, deliveryId, searchParams]);

    const handleUpdate = async (newStatus: string) => {
        if (!delivery) return;
        
        const result = await updateMissionStatus(delivery.id, delivery.orderType, newStatus);
        
        // Handle Settlement Failure (Insufficient Funds)
        if (typeof result === 'object' && (result as { error?: string }).error === 'PAYMENT_REQUIRED') {
            setIsPaymentDialogOpen(true);
            return;
        }

        if (result === true && newStatus === 'delivered') {
            router.replace('/agent/dashboard');
        }
    };

    if (isUserLoading || isLoading || !isLoaded) return <LoadingSpinner />;
    if (!delivery) return null;

    const isAtPickup = delivery.status === 'assigned' || delivery.status === 'ready' || delivery.status === 'pickup' || delivery.status === 'pending';
    const settlementUrl = typeof window !== 'undefined' ? `${window.location.origin}/settle/${delivery.orderType}/${delivery.id}` : '';

    return (
        <div className={cn("flex h-screen flex-col text-foreground font-display transition-colors duration-700 overflow-hidden", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm shrink-0">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Mission Manifest</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">#{delivery.id.substring(0,8).toUpperCase()}</h1>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} /> : <Moon size={20} />}
                    </Button>
                    <Badge variant="outline" className="hidden sm:flex h-10 px-4 rounded-xl border-primary/20 text-primary font-black uppercase text-[10px] bg-primary/5">
                        <Activity size={14} className="mr-2 animate-pulse" /> Live Dispatch
                    </Badge>
                </div>
            </header>

            <main className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
                
                <section className="h-[40vh] lg:flex-1 relative bg-secondary/20 shrink-0 lg:min-h-full">
                    <DeliveryLiveMap delivery={delivery} agent={agentUser} isDark={isDark} onRouteInfo={handleRouteInfo} />
                    <div className="absolute inset-0 bg-gradient-to-b from-background/20 via-transparent to-background/20 pointer-events-none"></div>
                    
                    <div className="absolute right-4 top-4 flex flex-col gap-2 z-10">
                        <button className="size-10 bg-background/80 backdrop-blur-md rounded-xl flex items-center justify-center border border-border shadow-xl active:scale-90 transition-transform">
                            <Plus size={20} />
                        </button>
                        <button className="size-10 bg-background/80 backdrop-blur-md rounded-xl flex items-center justify-center border border-border shadow-xl active:scale-90 transition-transform">
                            <Minus size={20} />
                        </button>
                        <button className="size-10 bg-primary rounded-xl flex items-center justify-center text-white shadow-neon mt-2 active:scale-90 transition-transform">
                            <LocateFixed size={20} />
                        </button>
                    </div>
                </section>

                <section className={cn("flex-1 lg:w-[420px] lg:flex-none border-t lg:border-t-0 lg:border-l border-border/50 shadow-2xl flex flex-col z-30 overflow-hidden", isDark ? "bg-[#0f0f0f]" : "bg-white")}>
                    <div className="flex-1 overflow-y-auto no-scrollbar pb-10">
                        <div className="p-8 space-y-10">
                            <div className="text-center space-y-2">
                                <div className="inline-flex items-center gap-2 mb-2">
                                    <CheckCircle2 className="text-primary size-6 animate-pulse" />
                                    <h2 className="text-2xl font-black uppercase tracking-tighter leading-none">{delivery.status.replace(/_/g, ' ')}</h2>
                                </div>
                                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-60">Manifest Intelligence Hub</p>
                            </div>

                            <div className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-sm space-y-8 relative overflow-hidden group">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>
                                
                                <div className="flex items-center gap-5">
                                    <div className="size-16 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-sm border border-primary/10">
                                        {delivery.orderType === 'food' ? <Utensils size={32} /> : <Package size={32} />}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Recipient Node</span>
                                        <h3 className="text-lg font-black uppercase tracking-tighter truncate text-foreground">{deliveryUser?.firstName} {deliveryUser?.lastName}</h3>
                                        <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20 mt-2 w-fit">
                                            <Star size={10} className="fill-current" /> <span>5.0 Verified</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-6 relative pl-2">
                                    <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-border/50"></div>
                                    <div className="flex items-start gap-5 relative z-10">
                                        <div className="size-3 rounded-full bg-primary ring-4 ring-background shadow-lg shadow-primary/40"></div>
                                        <div className="min-w-0">
                                            <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Pick Up Point</span>
                                            <p className="text-xs font-black uppercase truncate pr-4 text-foreground">{delivery.pickupLocation || 'Verified Kitchen Hub'}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-5 relative z-10">
                                        <div className="size-3 rounded-none rotate-45 bg-foreground ring-4 ring-background"></div>
                                        <div className="min-w-0">
                                            <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Final Destination</span>
                                            <p className="text-xs font-black uppercase truncate pr-4 text-foreground">{delivery.dropoffLocation}</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="pt-6 border-t border-border/10 flex items-center justify-between">
                                    <div className="flex flex-col">
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Est. Settlement</span>
                                        <span className="text-xl font-black text-primary tracking-tighter">₣ {(delivery.price || delivery.totalAmount || 0).toLocaleString()}</span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Route Data</span>
                                        <p className="text-xs font-black uppercase text-foreground">{routeInfo.distance || '--'} • {routeInfo.duration || '--'}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                                <div className={cn("size-12 rounded-xl mx-auto flex items-center justify-center border border-border shadow-sm text-primary", isDark ? "bg-[#1a1a1a]" : "bg-white")}>
                                    <ShieldCheck size={24} />
                                </div>
                                <div className="space-y-1">
                                    <h4 className="text-sm font-black uppercase tracking-tighter text-foreground">Protocol Sync active</h4>
                                    <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                        Node synchronization confirmed. Every mission manifest is secured by Horizon Cluster Node AM-04.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="p-6 bg-background/90 backdrop-blur-xl border-t border-border/50 space-y-4 shrink-0 pb-10 sticky bottom-0 z-40">
                        <div className="grid grid-cols-2 gap-4">
                            <Button variant="outline" className="h-14 rounded-2xl border-border bg-secondary/30 hover:bg-primary/5 hover:border-primary/30 flex flex-col gap-1 active:scale-95 transition-all" onClick={openChat} disabled={isChatCreating || !resolvedChatId}>
                                <MessageSquare className="size-5 text-primary transition-transform" />
                                <span className="text-[10px] font-black uppercase tracking-widest">{isChatCreating ? '...' : 'Secure Chat'}</span>
                            </Button>
                            <Button variant="outline" className="h-14 rounded-2xl border-border bg-secondary/30 hover:bg-primary/5 hover:border-primary/30 flex flex-col gap-1 active:scale-95 group transition-all" asChild>
                                <a href={`tel:${deliveryUser?.phoneNumber || ''}`}>
                                    <Phone className="size-5 text-primary group-hover:scale-110 transition-transform" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Direct Proxy</span>
                                </a>
                            </Button>
                        </div>

                        <Button 
                            onClick={() => handleUpdate(isAtPickup ? 'in_transit' : 'delivered')} 
                            disabled={isActionLoading}
                            className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-[1.5rem] text-sm uppercase tracking-[0.2em] shadow-2xl shadow-primary/40 flex items-center justify-between px-8 transition-all active:scale-[0.98] group relative overflow-hidden"
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                            <div className="flex flex-col items-start relative z-10 leading-none">
                                <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">{isActionLoading ? 'Syncing...' : 'Required Action'}</span>
                                <span>{isAtPickup ? 'Confirm Pickup' : 'Complete Mission'}</span>
                            </div>
                            <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10 shadow-lg">
                                {isActionLoading ? <Loader2 className="size-5 animate-spin" /> : <ArrowRight size={20} strokeWidth={3} />}
                            </div>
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
                            User wallet node has insufficient liquidity for this mission.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-8 space-y-8">
                        <div className="bg-secondary/20 p-6 rounded-[1.5rem] border border-border/50 text-center">
                            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-60">Outstanding Balance</span>
                            <h3 className="text-4xl font-black tracking-tighter text-foreground mt-2">₣ {(delivery.price || delivery.totalAmount || 0).toLocaleString()}</h3>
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
                                Client must scan this code or use the link shared via SMS/WhatsApp to settle via Mobile Money.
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

export default function AgentDeliveryPage() {
    return (
        <Suspense fallback={<LoadingSpinner />}>
            <DeliveryTerminalContent />
        </Suspense>
    );
}