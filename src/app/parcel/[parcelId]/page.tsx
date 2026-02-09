'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDoc, useFirestore, useUser } from '@/firebase';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Share, 
    Link as LinkIcon, 
    HelpCircle, 
    Star, 
    Phone, 
    MessageSquare, 
    Package, 
    CheckCircle2, 
    Clock, 
    MapPin, 
    Map, 
    ChevronRight 
} from 'lucide-react';
import { GoogleMap, useLoadScript, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/ui/verified-badge';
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
  itemDescription?: string;
  packageWeight?: number;
  userId: string;
  pickupCoords?: { lat: number, lng: number };
  dropoffCoords?: { lat: number, lng: number };
};

type Agent = {
    id: string;
    firstName: string;
    lastName: string;
    rating: number;
    photoUrl?: string;
    isVerified?: boolean;
    currentLocation?: { latitude: number; longitude: number };
};

const mapContainerStyle = {
  width: '100%',
  height: '100%',
};

const mapOptions: google.maps.MapOptions = {
    disableDefaultUI: true,
    zoomControl: false,
    styles: [ 
        { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
        { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
        { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212a37" }] },
    ],
};

const libraries: ('places')[] = ['places'];

function ParcelTrackingMap({ parcel, agent }: { parcel: Parcel, agent: Agent | null }) {
    const [directionsResponse, setDirectionsResponse] = React.useState<google.maps.DirectionsResult | null>(null);
    const mapRef = React.useRef<google.maps.Map | null>(null);

    React.useEffect(() => {
        if (!window.google || !parcel.pickupCoords || !parcel.dropoffCoords) return;

        const directionsService = new window.google.maps.DirectionsService();
        directionsService.route(
            {
                origin: parcel.pickupCoords,
                destination: parcel.dropoffCoords,
                travelMode: window.google.maps.TravelMode.DRIVING,
            },
            (result, status) => {
                if (status === google.maps.DirectionsStatus.OK && result) {
                    setDirectionsResponse(result);
                }
            }
        );
    }, [parcel.pickupCoords, parcel.dropoffCoords]);

    React.useEffect(() => {
        if (mapRef.current && agent?.currentLocation && parcel.dropoffCoords) {
            const bounds = new window.google.maps.LatLngBounds();
            bounds.extend(new window.google.maps.LatLng(agent.currentLocation.latitude, agent.currentLocation.longitude));
            bounds.extend(new window.google.maps.LatLng(parcel.dropoffCoords.lat, parcel.dropoffCoords.lng));
            mapRef.current.fitBounds(bounds, 100);
        }
    }, [agent?.currentLocation, parcel.dropoffCoords]);
    
    return (
        <GoogleMap
            mapContainerStyle={mapContainerStyle}
            center={parcel.pickupCoords || { lat: 0, lng: 0 }}
            zoom={12}
            options={mapOptions}
            onLoad={(map) => { mapRef.current = map; }}
        >
            {directionsResponse && (
                <DirectionsRenderer options={{
                    directions: directionsResponse,
                    suppressMarkers: true,
                    polylineOptions: { strokeColor: '#f20d0d', strokeWeight: 5, strokeOpacity: 0.8 },
                }} />
            )}
            {agent?.currentLocation && (
                <MarkerF 
                    position={{ lat: agent.currentLocation.latitude, lng: agent.currentLocation.longitude }}
                    icon={{
                        url: '/car-icon.svg',
                        scaledSize: new window.google.maps.Size(40, 40),
                        anchor: new window.google.maps.Point(20, 20),
                    }}
                    title={agent.firstName}
                />
            )}
             {parcel.dropoffCoords && (
                 <MarkerF 
                    position={parcel.dropoffCoords}
                    icon={{
                        url: '/home-pin.svg',
                        scaledSize: new window.google.maps.Size(40, 40),
                        anchor: new window.google.maps.Point(20, 40),
                    }}
                    title="Destination"
                />
            )}
        </GoogleMap>
    );
}

export default function ParcelTrackingPage() {
  const router = useRouter();
  const params = useParams();
  const parcelId = params.parcelId as string;
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  useEffect(() => {
    if (!firestore || !parcelId) return;

    const parcelRef = doc(firestore, 'parcels', parcelId);

    const unsubscribeParcel = onSnapshot(parcelRef, (docSnap) => {
        if (docSnap.exists()) {
            const parcelData = { id: docSnap.id, ...docSnap.data() } as Parcel;
            setParcel(parcelData);

            if (parcelData.status === 'delivered') {
                router.push(`/parcel/${parcelId}/complete`);
            }

            if (parcelData.agentId && (!agent || agent.id !== parcelData.agentId)) {
                const agentRef = doc(firestore, 'agents', parcelData.agentId);
                const unsubscribeAgent = onSnapshot(agentRef, (agentSnap) => {
                    if (agentSnap.exists()) {
                        setAgent({ id: agentSnap.id, ...agentSnap.data() } as Agent);
                    }
                    setIsLoading(false);
                }, () => setIsLoading(false));
                return () => unsubscribeAgent();
            } else {
                setIsLoading(false);
            }
        } else {
            setIsLoading(false);
        }
    }, (error) => {
        console.error("Error fetching parcel:", error);
        setIsLoading(false);
    });

    return () => unsubscribeParcel();
  }, [firestore, parcelId, agent, router]);
  
  const handleShare = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Track Eatalyft Delivery',
          text: `Real-time tracking for ID #${parcel?.trackingId}`,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast({ title: 'Link Copied', description: 'Tracking URL secured to clipboard.' });
      }
    } catch (error) {
       await navigator.clipboard.writeText(shareUrl);
       toast({ title: 'Link Copied' });
    }
  };

  if (isLoading || isUserLoading) return <LoadingSpinner />;
  
  if (!user || (parcel && parcel.userId !== user.uid)) {
     return <div className="flex h-screen items-center justify-center p-8 uppercase font-black text-muted-foreground">Access Restricted</div>;
  }

  if (!parcel) {
    return <div className="flex h-screen items-center justify-center p-8 uppercase font-black text-muted-foreground">Delivery Not Found</div>;
  }

  const timelineSteps = [
    { status: 'requested', label: 'Order Placed', icon: CheckCircle2 },
    { status: 'pickup', label: 'Package Picked Up', icon: Clock },
    { status: 'in_transit', label: 'Out for Delivery', icon: Map },
    { status: 'delivered', label: 'Arriving Soon', icon: MapPin },
  ];

  const currentStatusIndex = ['requested', 'pickup', 'in_transit', 'delivered'].findIndex(status => status === parcel.status);

  return (
    <div className="bg-background-dark font-display text-white overflow-x-hidden min-h-screen flex flex-col relative max-w-md mx-auto w-full border-x shadow-2xl animate-in fade-in duration-[length:700ms]">
        <header className="fixed top-0 left-0 right-0 z-50 bg-background-dark/90 backdrop-blur-md border-b border-white/5">
            <div className="flex items-center px-4 py-3 justify-between">
                <Button variant="ghost" size="icon" className="rounded-full size-10 bg-white/5" onClick={() => router.back()}>
                    <ArrowLeft className="size-5" />
                </Button>
                <h2 className="text-sm font-black uppercase tracking-[0.2em] flex-1 text-center">Track Mission</h2>
                <Button variant="ghost" size="icon" className="rounded-full size-10 bg-white/5" onClick={handleShare}>
                    <Share className="size-5" />
                </Button>
            </div>
        </header>

        <div className="relative w-full h-[45vh] mt-0 overflow-hidden">
             {isLoaded ? (
                <ParcelTrackingMap parcel={parcel} agent={agent} />
             ) : <div className="bg-[#121212] w-full h-full flex items-center justify-center">Initializing Map...</div> }
            <div className="absolute bottom-0 left-0 w-full h-24 bg-gradient-to-t from-background-dark to-transparent z-10"></div>
        </div>

        <main className="relative z-20 -mt-16 px-6 pb-32 flex flex-col gap-6">
            <div className="rounded-[2rem] bg-card p-1 shadow-2xl border border-white/5 backdrop-blur-xl">
                <div className="p-4 rounded-[1.8rem] bg-gradient-to-br from-[#2a1313] to-[#1a0c0c]">
                    <div className="flex items-end justify-between mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-2">
                                <span className="relative flex h-2.5 w-2.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
                                </span>
                                <p className="text-primary font-black text-[10px] uppercase tracking-[0.2em]">{parcel.status.replace('_', ' ')}</p>
                            </div>
                            <div className="flex items-baseline gap-2">
                                <h1 className="text-4xl font-black tracking-tighter text-white">12 mins</h1>
                                <span className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">To Node</span>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-white font-black text-lg leading-none">11:42 AM</p>
                            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1">Est. Arrival</p>
                        </div>
                    </div>
                    
                    <div className="h-px w-full bg-white/5 mb-6"></div>
                    
                    <div className="flex items-center justify-between gap-4">
                        {agent ? (
                            <>
                                <div className="flex items-center gap-4 min-w-0">
                                     <div className="relative shrink-0">
                                        <Avatar className="size-14 border-2 border-primary p-0.5">
                                            <AvatarImage src={agent.photoUrl} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary">{agent.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        {agent.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 size-5 border-4 border-background-dark" />}
                                    </div>
                                    <div className="flex flex-col min-w-0">
                                        <p className="text-white font-black text-sm uppercase tracking-tighter truncate">{agent.firstName} {agent.lastName[0]}.</p>
                                        <div className="flex items-center gap-1.5 text-muted-foreground mt-1">
                                            <div className="flex items-center gap-0.5 bg-amber-500/10 text-amber-500 px-1.5 py-0.5 rounded-md text-[10px] font-black">
                                                <Star className="size-2.5 fill-current" />
                                                <span>{agent.rating}</span>
                                            </div>
                                            <span className="text-[10px] font-bold uppercase tracking-widest opacity-60">Fleet Agent</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Button size="icon" variant="outline" className="size-11 rounded-2xl bg-white/5 border-white/10 hover:bg-primary hover:border-primary transition-all">
                                        <MessageSquare className="size-5" />
                                    </Button>
                                    <Button size="icon" className="size-11 rounded-2xl shadow-lg shadow-primary/20">
                                        <Phone className="size-5" />
                                    </Button>
                                </div>
                            </>
                        ) : (
                           <div className="flex items-center gap-3 animate-pulse">
                               <div className="size-12 rounded-2xl bg-secondary/50"></div>
                               <p className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground opacity-40">Connecting to Pilot...</p>
                           </div>
                        )}
                    </div>
                </div>
            </div>
            
            <section className="space-y-4">
                <div className="flex items-center justify-between px-1">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Mission Logs</h3>
                    <span className="text-[9px] font-black text-primary bg-primary/10 px-2 py-0.5 rounded-full uppercase tracking-widest">#{parcel.trackingId}</span>
                </div>
                
                <div className="bg-card rounded-[1.5rem] p-6 border border-border/50 shadow-sm space-y-8">
                    {timelineSteps.map((step, index) => {
                        const isActive = index <= currentStatusIndex;
                        const StepIcon = step.icon;
                        return (
                            <div key={step.status} className={cn("flex gap-5 relative", !isActive && "opacity-30")}>
                                {index < timelineSteps.length - 1 && (
                                    <div className={cn("absolute left-5 top-8 bottom-[-20px] w-0.5 border-l-2 border-dashed z-0", isActive ? "border-primary" : "border-border/50")}></div>
                                )}
                                <div className={cn("relative z-10 size-10 rounded-xl flex items-center justify-center shrink-0 border-2 transition-all duration-[length:500ms]", isActive ? "bg-primary/10 border-primary text-primary shadow-[0_0_15px_rgba(242,13,13,0.3)]" : "bg-secondary border-border/50 text-muted-foreground")}>
                                    <StepIcon size={18} />
                                </div>
                                <div className="flex-1 min-w-0 pt-1">
                                    <p className={cn("text-sm font-black uppercase tracking-tighter", isActive ? "text-white" : "text-muted-foreground")}>{step.label}</p>
                                    <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-1">{isActive ? 'Synchronized' : 'Pending'}</p>
                                </div>
                            </div>
                        )
                    })}
                </div>
            </section>

            <section className="bg-card rounded-[1.5rem] p-5 border border-border/50 shadow-sm flex items-center gap-5 group hover:border-primary/30 transition-all cursor-pointer">
                <div className="size-16 rounded-2xl bg-secondary flex items-center justify-center shrink-0 border border-border/50 group-hover:bg-primary/10 transition-colors">
                    <Package className="size-8 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <div className="flex-1 min-w-0">
                    <h4 className="text-white font-black text-base uppercase tracking-tighter truncate">{parcel.itemName || 'Standard Asset'}</h4>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">Weight: {parcel.packageWeight || 'N/A'} KG</p>
                </div>
                <ChevronRight className="size-5 text-muted-foreground opacity-30 group-hover:opacity-100 transition-all" />
            </section>
        </main>
        
        <footer className="fixed bottom-0 left-0 right-0 w-full max-w-md mx-auto bg-background-dark/90 backdrop-blur-xl border-t border-white/5 p-6 z-40">
            <div className="flex gap-4">
                <Button variant="outline" className="flex-1 h-14 rounded-2xl border-white/10 bg-white/5 text-white font-black uppercase tracking-widest text-xs hover:bg-white/10 transition-all" asChild>
                    <Link href="/contact">
                      Assistance Hub
                    </Link>
                </Button>
                <Button className="flex-1 h-14 rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20" asChild>
                    <Link href="/dashboard">Return to Hub</Link>
                </Button>
            </div>
        </footer>
        
        <BottomNav />
    </div>
  );
}