'use client';

/**
 * @fileOverview Horizon High-Fidelity Food Tracking Terminal.
 * Synchronized culinary mission manifest featuring real-time state updates,
 * geospatial tracking, and agent coordination nodes.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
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
    ChevronRight,
    Utensils,
    Activity,
    ArrowRight,
    Zap,
    ChefHat,
    ShoppingBag,
    Bike,
    XCircle
} from 'lucide-react';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { GoogleMap, DirectionsRenderer } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';

type Order = {
  id: string;
  vendorId: string;
  userId: string;
  agentId?: string;
  totalAmount: number;
  status: 'pending' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
  items?: { name: string; quantity: number; price: number }[];
  orderDate: any;
  chatId?: string;
  deliveryAddress?: string;
  deliveryCoords?: { lat: number, lng: number };
};

type Restaurant = {
    id: string;
    name: string;
    address: string;
    photoUrl?: string;
    location?: { latitude: number; longitude: number };
};

type Agent = {
    id: string;
    firstName: string;
    lastName: string;
    rating: number;
    photoUrl?: string;
    phoneNumber?: string;
    currentLocation?: { latitude: number; longitude: number };
};

const mapContainerStyle = { width: '100%', height: '100%' };
const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
];

function FoodTrackingMap({ order, restaurant, agent, isDark, onRouteInfo }: { 
    order: Order, 
    restaurant: Restaurant | null,
    agent: Agent | null, 
    isDark: boolean,
    onRouteInfo: (info: { distance: string, duration: string }) => void 
}) {
    const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
    const mapRef = useRef<google.maps.Map | null>(null);

    const restaurantCoords = useMemo(() => {
        if (!restaurant?.location) return null;
        return { lat: restaurant.location.latitude, lng: restaurant.location.longitude };
    }, [restaurant]);

    const deliveryCoords = useMemo(() => {
        if (!order.deliveryCoords) return null;
        return order.deliveryCoords;
    }, [order.deliveryCoords]);

    useEffect(() => {
        if (!window.google || !restaurantCoords || !deliveryCoords) return;
        const svc = new google.maps.DirectionsService();
        svc.route({
            origin: restaurantCoords,
            destination: deliveryCoords,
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
                    bounds.extend(restaurantCoords);
                    bounds.extend(deliveryCoords);
                    if (agent?.currentLocation) {
                        bounds.extend({ lat: agent.currentLocation.latitude, lng: agent.currentLocation.longitude });
                    }
                    mapRef.current.fitBounds(bounds, 100);
                }
            }
        });
    }, [restaurantCoords, deliveryCoords, agent?.currentLocation, onRouteInfo]);

    return (
        <GoogleMap 
            onLoad={(m) => { mapRef.current = m; }}
            mapContainerStyle={mapContainerStyle} 
            center={restaurantCoords || { lat: 4.04, lng: 9.7 }} 
            zoom={14} 
            options={{ disableDefaultUI: true, styles: isDark ? darkMapStyle : [] }}
        >
            {directions && <DirectionsRenderer directions={directions} options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#f20d0d', strokeOpacity: 0.8, strokeWeight: 6 } }} />}
            {agent?.currentLocation && <AdvancedMarker position={{ lat: agent.currentLocation.latitude, lng: agent.currentLocation.longitude }} icon={{ url: '/car-icon.svg', scaledSize: new window.google.maps.Size(40, 40), anchor: new window.google.maps.Point(20, 20) }} />}
            {restaurantCoords && <AdvancedMarker position={restaurantCoords} icon={{ url: '/restaurant-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }} />}
            {deliveryCoords && <AdvancedMarker position={deliveryCoords} icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(40, 40), anchor: new window.google.maps.Point(20, 40) }} />}
        </GoogleMap>
    );
}

function FoodTrackingContent() {
    const router = useRouter();
    const params = useParams();
    const orderId = params.orderId as string;
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    
    const [order, setOrder] = useState<Order | null>(null);
    const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
    const [agent, setAgent] = useState<Agent | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isDark, setIsDark] = useState(false);
    const [routeInfo, setRouteInfo] = useState({ distance: '', duration: '' });
    const [isCancelling, setIsCancelling] = useState(false);

    const handleCancelOrder = async () => {
        if (!order) return;
        setIsCancelling(true);
        try {
            const result = await cancelMissionAndRefund({ missionId: order.id, missionType: 'Food' });
            if (result.success) {
                toast({ title: 'Order canceled', description: 'Any prepaid amount has been refunded to your wallet.', variant: 'success' });
                router.push(`/canceled/food/${order.id}`);
            } else {
                throw new Error((result as any).error || 'Cancellation failed');
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Could not cancel', description: e.message || 'Please try again or contact support.' });
        } finally {
            setIsCancelling(false);
        }
    };

    const { isLoaded, loadError } = useGoogleMaps();

    const handleRouteInfo = useCallback((info: { distance: string, duration: string }) => {
        setRouteInfo(info);
    }, []);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
        
        if (!firestore || !orderId) return;

        const unsubOrder = onSnapshot(doc(firestore, 'food_orders', orderId), async (snap) => {
            if (snap.exists()) {
                const data = { ...(snap.data() as Omit<Order, 'id'>), id: snap.id };
                setOrder(data);
                // Contextual notify moment (Phase 5): order tracking is the
                // meaningful moment — PromptManager queues the pre-prompt
                // (once per order, never on load). Native dialog only on accept.
                try {
                  const key = `eatalyft_notify_moment_${orderId}`;
                  if (!sessionStorage.getItem(key)) {
                    sessionStorage.setItem(key, '1');
                    window.dispatchEvent(
                      new CustomEvent('eatalyft:notify-moment', { detail: 'Get live updates for this order?' }),
                    );
                  }
                } catch { /* noop */ }

                if (data.status === 'cancelled') {
                    router.push(`/canceled/food/${orderId}`);
                    return;
                }
                if (data.status === 'delivered') {
                    router.push(`/history/food/${orderId}`);
                    return;
                }

                if (data.vendorId) {
                    const vSnap = await getDoc(doc(firestore, 'vendors', data.vendorId));
                    if (vSnap.exists()) setRestaurant({ ...(vSnap.data() as Omit<Restaurant, 'id'>), id: vSnap.id });
                }

                if (data.agentId) {
                    onSnapshot(doc(firestore, 'agents', data.agentId), (aSnap) => {
                        if (aSnap.exists()) setAgent({ ...(aSnap.data() as Omit<Agent, 'id'>), id: aSnap.id });
                    });
                }
                setIsLoading(false);
            } else {
                setIsLoading(false);
                router.replace('/user/dashboard');
            }
        });

        return () => unsubOrder();
    }, [firestore, orderId, router]);

    if (isLoading || isUserLoading || !isLoaded) return <LoadingSpinner />;
    if (!order) return null;

    const timeline = [
        { status: 'pending', label: 'Accepted', icon: Clock },
        { status: 'preparing', label: 'Preparing', icon: ChefHat },
        { status: 'ready', label: 'At Counter', icon: ShoppingBag },
        { status: 'out_for_delivery', label: 'In Transit', icon: Bike },
        { status: 'delivered', label: 'Arrived', icon: CheckCircle2 },
    ];

    const currentIdx = timeline.findIndex(s => s.status === order.status);
    const restaurantPhoto = restaurant?.photoUrl || PlaceHolderImages.find(p => p.id === 'restaurant-1')?.imageUrl;

    return (
        <div className="relative h-svh w-full overflow-hidden bg-background text-foreground font-display transition-colors duration-700 flex flex-col">
            {/* Cinematic Map Layer */}
            <div className="absolute inset-0 z-0">
                <FoodTrackingMap 
                    order={order} 
                    restaurant={restaurant} 
                    agent={agent} 
                    isDark={isDark} 
                    onRouteInfo={handleRouteInfo} 
                />
                <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-transparent to-background pointer-events-none"></div>
            </div>

            {/* High-Fidelity Header */}
            <header className="fixed top-0 left-0 right-0 z-50 pt-12 px-6 flex items-center justify-between pointer-events-none">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 text-foreground pointer-events-auto shadow-xl active:scale-95 transition-all" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col items-center pointer-events-auto bg-card/40 backdrop-blur-md px-4 py-1.5 rounded-2xl border border-border/50 shadow-xl">
                    <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Live Mission</span>
                    <h2 className="text-xs font-black uppercase tracking-widest mt-0.5">#{order.id.substring(0,8).toUpperCase()}</h2>
                </div>
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 text-foreground pointer-events-auto shadow-xl">
                    <Share size={18} />
                </Button>
            </header>

            {/* Reactive Information Panel */}
            <main className="flex-1 flex flex-col lg:flex-row pointer-events-none relative z-10">
                <div className={cn(
                    "pointer-events-auto w-full md:w-[420px] mt-auto md:mt-0 bg-background/95 md:bg-background/80 backdrop-blur-2xl border-t md:border-t-0 md:border-r border-border/50 shadow-2xl flex flex-col transition-all duration-700",
                    "max-h-[85vh] md:max-h-full overflow-hidden"
                )}>
                    <div className="md:hidden w-12 h-1.5 bg-border/50 rounded-full mx-auto mt-4 mb-2 shrink-0"></div>
                    
                    <div className="flex-1 overflow-y-auto no-scrollbar pt-4 lg:pt-24 px-6 space-y-10 pb-40">
                        
                        {/* Intelligence HUB Card */}
                        <section className="bg-card/50 rounded-[2.5rem] p-1 border border-border/50 shadow-inner group">
                            <div className="p-8 rounded-[2.2rem] bg-secondary/30 relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>
                                
                                <div className="flex flex-col gap-8 relative z-10">
                                    <div className="flex items-start justify-between">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2 mb-2">
                                                <div className="size-2 rounded-full bg-primary animate-pulse"></div>
                                                <span className="text-primary font-black text-[10px] uppercase tracking-[0.2em]">{order.status.replace('_', ' ')}</span>
                                            </div>
                                            <h2 className="text-5xl font-black tracking-tighter text-foreground">{routeInfo.duration || 'Syncing...'}</h2>
                                            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] mt-3 opacity-60">Estimated Dispatch Time</p>
                                        </div>
                                    </div>
                                    <div className="h-px w-full bg-border/50"></div>
                                    
                                    {agent ? (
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
                                                <Button size="icon" className="size-12 rounded-2xl shadow-xl shadow-primary/30 active:scale-90" asChild><Link href={order.chatId ? `/chat/${order.chatId}` : '#'}><MessageSquare size={20}/></Link></Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="p-6 rounded-[1.5rem] bg-background/50 border border-dashed border-border flex flex-col items-center text-center gap-3">
                                            <div className="size-10 rounded-xl bg-primary/5 flex items-center justify-center text-primary"><Activity className="animate-pulse size-6" /></div>
                                            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Assigning Pilot Node...</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </section>

                        {/* Mission Manifest List */}
                        <section className="space-y-4">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Mission Contents</h3>
                            <div className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-sm space-y-4">
                                {order.items?.map((item, i) => (
                                    <div key={i} className="flex justify-between items-center py-2 border-b last:border-0 border-border/10">
                                        <div className="flex items-center gap-3">
                                            <Badge variant="secondary" className="font-black text-[10px] h-6 w-6 p-0 flex items-center justify-center rounded-lg">{item.quantity}</Badge>
                                            <span className="text-sm font-bold uppercase tracking-tight">{item.name}</span>
                                        </div>
                                        <span className="text-sm font-black text-primary">₣{item.price.toLocaleString()}</span>
                                    </div>
                                ))}
                                <div className="pt-4 flex justify-between items-end">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Settlement Total</span>
                                    <span className="text-2xl font-black text-foreground tracking-tighter">₣{order.totalAmount.toLocaleString()}</span>
                                </div>
                            </div>
                        </section>

                        {/* Lifecycle Timeline */}
                        <section className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-sm space-y-10">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Mission Timeline</h3>
                            {timeline.map((step, index) => {
                                const isActive = index <= currentIdx;
                                const StepIcon = step.icon;
                                return (
                                    <div key={step.status} className={cn("flex gap-6 relative transition-all duration-700", !isActive && "opacity-20 grayscale")}>
                                        {index < timeline.length - 1 && <div className={cn("absolute left-[1.25rem] top-10 bottom-[-20px] w-px border-l-2 border-dashed transition-colors duration-1000", isActive ? "border-primary" : "border-border/50")}></div>}
                                        <div className={cn("relative z-10 size-10 rounded-2xl flex items-center justify-center shrink-0 border-2 transition-all", isActive ? "bg-primary/10 border-primary text-primary shadow-xl" : "bg-secondary border-border/50 text-muted-foreground")}><StepIcon size={20} /></div>
                                        <div className="flex flex-1 min-w-0 pt-1">
                                            <p className={cn("text-base font-black uppercase tracking-tight leading-none", isActive ? "text-foreground" : "text-muted-foreground")}>{step.label}</p>
                                            <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground opacity-60">{isActive ? 'Verified' : 'Node Pending'}</p>
                                        </div>
                                    </div>
                                )
                            })}
                        </section>

                        <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner mb-10">
                            <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                                <ShieldCheck size={24} />
                            </div>
                            <div className="space-y-1">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-foreground">Integrity Shield Active</h4>
                                <p className="text-[8px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                    End-to-end synchronized with the Horizon Hub. Node AM-04 verified.
                                </p>
                            </div>
                        </div>
                    </div>
                    
                    <div className="p-6 lg:p-8 bg-background/95 border-t border-border/50 shrink-0 lg:mb-0 space-y-3">
                        <Button className="w-full h-16 bg-secondary hover:bg-secondary/80 text-foreground font-black rounded-2xl text-xs uppercase tracking-widest active:scale-[0.98] transition-all" asChild>
                            <Link href="/user/dashboard">Back to Hub</Link>
                        </Button>
                        {(order.status === 'pending' || order.status === 'preparing') && (
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="ghost" disabled={isCancelling} className="w-full h-12 text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/60 hover:text-destructive hover:bg-destructive/5 transition-all">
                                        <XCircle className="size-3.5 mr-2" />
                                        {isCancelling ? 'Canceling order...' : 'Cancel Order'}
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Cancel this food order?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            {order.status === 'preparing'
                                                ? 'The restaurant has already started preparing your order. Cancellation may not be possible — please contact support if the kitchen rejects the request.'
                                                : 'Your order has not been started yet. You will receive a full refund to your wallet.'}
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Keep Order</AlertDialogCancel>
                                        <AlertDialogAction onClick={handleCancelOrder} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                            Yes, Cancel
                                        </AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}

export default function FoodTrackingPage() {
    return (
        <Suspense fallback={<LoadingSpinner />}>
            <FoodTrackingContent />
        </Suspense>
    );
}