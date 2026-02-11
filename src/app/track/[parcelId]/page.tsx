'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore } from '@/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Share, 
    MapPin, 
    Clock, 
    Package, 
    ShieldCheck, 
    CheckCircle2, 
    Navigation, 
    User, 
    Phone, 
    MessageSquare, 
    Star, 
    ChevronRight,
    Search,
    Zap,
    Maximize,
    Box,
    Activity,
    ArrowRight
} from 'lucide-react';
import { GoogleMap, useLoadScript, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';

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

const mapContainerStyle = { width: '100%', height: '100%' };
const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212a37" }] },
];

const mapOptions = { disableDefaultUI: true, zoomControl: false, styles: darkMapStyle };
const libraries: ('places')[] = ['places'];

function TrackingMap({ parcel, agent }: { parcel: Parcel, agent: Agent | null }) {
    const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
    const mapRef = React.useRef<google.maps.Map | null>(null);

    useEffect(() => {
        if (!window.google || !parcel.pickupCoords || !parcel.dropoffCoords) return;
        const svc = new google.maps.DirectionsService();
        svc.route({
            origin: parcel.pickupCoords,
            destination: parcel.dropoffCoords,
            travelMode: google.maps.TravelMode.DRIVING,
        }, (res, stat) => {
            if (stat === 'OK' && res) setDirections(res);
        });
    }, [parcel.pickupCoords, parcel.dropoffCoords]);

    useEffect(() => {
        if (mapRef.current && agent?.currentLocation && parcel.dropoffCoords) {
            const bounds = new window.google.maps.LatLngBounds();
            bounds.extend({ lat: agent.currentLocation.latitude, lng: agent.currentLocation.longitude });
            bounds.extend(parcel.dropoffCoords);
            mapRef.current.fitBounds(bounds, 100);
        }
    }, [agent?.currentLocation, parcel.dropoffCoords]);

    return (
        <GoogleMap 
            onLoad={(m) => { mapRef.current = m; }}
            mapContainerStyle={mapContainerStyle} 
            center={parcel.pickupCoords || { lat: 0, lng: 0 }} 
            zoom={12} 
            options={mapOptions}
        >
            {directions && <DirectionsRenderer directions={directions} options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#f20d0d', strokeWeight: 5, strokeOpacity: 0.8 } }} />}
            {agent?.currentLocation && <MarkerF position={{ lat: agent.currentLocation.latitude, lng: agent.currentLocation.longitude }} icon={{ url: '/car-icon.svg', scaledSize: new window.google.maps.Size(40, 40), anchor: new window.google.maps.Point(20, 20) }} />}
            {parcel.dropoffCoords && <MarkerF position={parcel.dropoffCoords} icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(40, 40), anchor: new window.google.maps.Point(20, 40) }} />}
        </GoogleMap>
    );
}

export default function PublicTrackingPage() {
  const router = useRouter();
  const params = useParams();
  const parcelId = params.parcelId as string;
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
    const unsubParcel = onSnapshot(doc(firestore, 'parcels', parcelId), (snap) => {
        if (snap.exists()) {
            const data = { id: snap.id, ...snap.data() } as Parcel;
            setParcel(data);
            if (data.agentId) {
                onSnapshot(doc(firestore, 'agents', data.agentId), (aSnap) => {
                    if (aSnap.exists()) setAgent({ id: aSnap.id, ...aSnap.data() } as Agent);
                    setIsLoading(false);
                });
            } else {
                setIsLoading(false);
            }
        } else {
            setIsLoading(false);
            toast({ variant: 'destructive', title: 'Mission Record Missing' });
        }
    });
    return () => unsubParcel();
  }, [firestore, parcelId]);

  const handleShare = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Track Eatalyft Delivery',
          text: `Mission: #${parcel?.trackingId}`,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast({ title: 'Link Copied' });
      }
    } catch (e) {
       toast({ title: 'Link Copied' });
    }
  };
  
  if (isLoading || !isLoaded) return <LoadingSpinner />;
  if (!parcel) return <div className="flex h-screen flex-col items-center justify-center p-8 text-center uppercase font-black opacity-20">Node Missing</div>;

  const timeline = [
    { status: 'requested', label: 'Manifest Created', icon: CheckCircle2 },
    { status: 'pickup', label: 'Asset Secured', icon: Clock },
    { status: 'in_transit', label: 'In Corridor', icon: Navigation },
    { status: 'delivered', label: 'Arrived', icon: MapPin },
  ];

  const currentIdx = ['requested', 'pickup', 'in_transit', 'delivered'].findIndex(s => s === parcel.status);

  return (
    <div className="relative h-svh w-full overflow-hidden bg-background text-foreground font-display transition-colors duration-700 antialiased selection:bg-primary selection:text-white">
        <div className="absolute inset-0 z-0">
            <TrackingMap parcel={parcel} agent={agent} />
            <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-transparent to-background pointer-events-none"></div>
        </div>

        <header className="absolute top-0 left-0 right-0 z-20 pt-12 px-6 flex items-center justify-between pointer-events-none">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 text-foreground pointer-events-auto shadow-sm" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col items-center">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Mission Protocol</span>
                <h2 className="text-sm font-black uppercase tracking-widest mt-0.5">#{parcel.trackingId}</h2>
            </div>
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 text-foreground pointer-events-auto shadow-sm" onClick={handleShare}>
                <Share size={18} />
            </Button>
        </header>

        <div className="absolute inset-0 z-10 flex flex-col md:flex-row pointer-events-none">
            <div className={cn(
                "pointer-events-auto w-full md:w-[400px] h-fit md:h-full mt-auto md:mt-0 transition-all duration-700 bg-background/95 md:bg-background/80 backdrop-blur-2xl border-t md:border-t-0 md:border-r border-border/50 shadow-2xl flex flex-col",
                "animate-in slide-in-from-bottom-full md:slide-in-from-left-full"
            )}>
                <div className="md:hidden w-12 h-1.5 bg-muted rounded-full mx-auto mt-4 mb-2"></div>

                <div className="flex-1 overflow-y-auto no-scrollbar pt-4 md:pt-24 px-6 space-y-10">
                    <section className="bg-card/50 rounded-[2.5rem] p-1 border border-border/50 shadow-inner">
                        <div className="p-6 rounded-[2.2rem] bg-secondary/30">
                            <div className="flex items-end justify-between mb-8">
                                <div>
                                    <div className="flex items-center gap-2 mb-2">
                                        <span className="relative flex h-2 w-2">
                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                                        </span>
                                        <p className="text-primary font-black text-[9px] uppercase tracking-[0.2em]">{parcel.status.replace('_', ' ')}</p>
                                    </div>
                                    <h2 className="text-4xl font-black tracking-tighter text-foreground">12 mins</h2>
                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">Estimating distance to node</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-foreground font-black text-xl leading-none">11:42 AM</p>
                                    <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-widest mt-1.5">Est. Arrival</p>
                                </div>
                            </div>
                            
                            <div className="h-px w-full bg-border/50 mb-8"></div>
                            
                            <div className="flex items-center justify-between gap-4">
                                {agent ? (
                                    <>
                                        <div className="flex items-center gap-4 min-w-0">
                                             <div className="relative shrink-0">
                                                <Avatar className="size-14 border-2 border-primary/20 p-0.5 shadow-xl">
                                                    <AvatarImage src={agent.photoUrl} className="object-cover" />
                                                    <AvatarFallback className="font-black bg-secondary text-primary uppercase text-lg">{agent.firstName[0]}</AvatarFallback>
                                                </Avatar>
                                                {agent.isVerified && <div className="absolute -bottom-1 -right-1 bg-primary text-white rounded-full size-5 flex items-center justify-center border-2 border-background shadow-lg"><ShieldCheck size={12}/></div>}
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <p className="text-foreground font-black text-base uppercase tracking-tighter truncate leading-none">{agent.firstName} {agent.lastName[0]}.</p>
                                                <div className="flex items-center gap-2 text-muted-foreground mt-2">
                                                    <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[10px] font-black border border-amber-500/20">
                                                        <Star className="size-3 fill-current" />
                                                        <span>{agent.rating}</span>
                                                    </div>
                                                    <span className="text-[9px] font-black uppercase tracking-widest opacity-60">Elite Pilot</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Button size="icon" variant="outline" className="size-12 rounded-2xl bg-background border-border/50 hover:bg-primary hover:text-white transition-all"><MessageSquare size={20}/></Button>
                                            <Button size="icon" className="size-12 rounded-2xl shadow-xl shadow-primary/30"><Phone size={20}/></Button>
                                        </div>
                                    </>
                                ) : (
                                   <div className="flex items-center gap-4 animate-pulse opacity-40 py-2">
                                       <div className="size-14 rounded-2xl bg-secondary"></div>
                                       <div className="space-y-2">
                                           <div className="h-4 w-32 bg-secondary rounded"></div>
                                           <div className="h-2 w-20 bg-secondary rounded"></div>
                                       </div>
                                   </div>
                                )}
                            </div>
                        </div>
                    </section>

                    <section className="space-y-6">
                        <div className="flex items-center justify-between px-1">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Mission Timeline</h3>
                            <Activity size={14} className="text-primary animate-pulse" />
                        </div>
                        
                        <div className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-sm space-y-10 relative overflow-hidden">
                            {timeline.map((step, index) => {
                                const isActive = index <= currentIdx;
                                const StepIcon = step.icon;
                                return (
                                    <div key={step.status} className={cn("flex gap-6 relative transition-all duration-700", !isActive && "opacity-20 grayscale-[0.5]")}>
                                        {index < timeline.length - 1 && (
                                            <div className={cn("absolute left-[1.25rem] top-10 bottom-[-20px] w-px border-l-2 border-dashed z-0 transition-colors duration-1000", isActive ? "border-primary" : "border-border/50")}></div>
                                        )}
                                        <div className={cn("relative z-10 size-10 rounded-2xl flex items-center justify-center shrink-0 border-2 transition-all duration-700", isActive ? "bg-primary/10 border-primary text-primary shadow-xl shadow-primary/20 scale-110" : "bg-secondary border-border/50 text-muted-foreground")}>
                                            <StepIcon size={20} />
                                        </div>
                                        <div className="flex flex-1 min-w-0 pt-1">
                                            <div className="space-y-1">
                                                <p className={cn("text-base font-black uppercase tracking-tight leading-none", isActive ? "text-foreground" : "text-muted-foreground")}>{step.label}</p>
                                                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground opacity-60">{isActive ? 'Synchronized with Hub' : 'System Pending'}</p>
                                            </div>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </section>

                    <section className="bg-card rounded-[2rem] p-6 border border-border/50 shadow-sm flex items-center gap-6 group hover:border-primary/30 transition-all cursor-pointer overflow-hidden relative active:scale-[0.98]">
                        <div className="size-16 rounded-[1.5rem] bg-secondary flex items-center justify-center shrink-0 border border-border/50 group-hover:bg-primary group-hover:text-white transition-all duration-700 shadow-inner">
                            <Box size={32} strokeWidth={1.5} className="group-hover:scale-110 transition-transform duration-700" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <h4 className="font-black text-lg uppercase tracking-tighter truncate leading-none text-foreground">{parcel.itemName || 'Standard Asset'}</h4>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-2">Weight: {parcel.packageWeight || 'N/A'} KG • Integrity Verified</p>
                        </div>
                        <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    </section>

                    <div className="pt-4 flex flex-col items-center gap-4 text-center opacity-40">
                        <p className="text-[10px] font-black uppercase tracking-[0.4em] leading-relaxed">
                            Horizon Cluster Node: AM-04-LOG
                        </p>
                    </div>
                </div>

                <div className="p-6 md:p-8 bg-background/95 border-t border-border/50 shrink-0 shadow-[0_-10px_40px_rgba(0,0,0,0.1)]">
                    <Button className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl text-xs uppercase tracking-[0.3em] shadow-2xl shadow-primary/30 flex items-center justify-center gap-3 active:scale-[0.98] transition-all group" asChild>
                        <Link href="/signup">
                            <span>Join the Network</span>
                            <ArrowRight className="size-5 group-hover:translate-x-1 transition-transform" />
                        </Link>
                    </Button>
                </div>
            </div>
        </div>
    </div>
  );
}
