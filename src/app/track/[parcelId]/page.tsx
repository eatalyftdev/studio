'use client';

import React, { useState, useEffect } from 'react';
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
    Box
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
            const bounds = new google.maps.LatLngBounds();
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
        if (doc(firestore, 'parcels', parcelId)) {
            if (snap.exists()) {
                const data = { id: snap.id, ...snap.data() } as Parcel;
                setParcel(data);
                if (data.agentId) {
                    onSnapshot(doc(firestore, 'agents', data.agentId), (aSnap) => {
                        if (aSnap.exists()) setAgent({ id: aSnap.id, ...aSnap.data() } as Agent);
                        setIsLoading(false);
                    });
                } else setIsLoading(false);
            } else {
                setIsLoading(false);
                toast({ variant: 'destructive', title: 'Mission Record Severed' });
            }
        }
    });
    return () => unsubParcel();
  }, [firestore, parcelId]);
  
  if (isLoading || !isLoaded) return <LoadingSpinner />;
  if (!parcel) return <div className="flex h-screen flex-col items-center justify-center p-8 bg-background-dark text-white text-center uppercase font-black opacity-20">Record Node Missing</div>;

  const timeline = [
    { status: 'requested', label: 'Manifest Created', icon: CheckCircle2 },
    { status: 'pickup', label: 'Asset Secured', icon: Clock },
    { status: 'in_transit', label: 'In Corridor', icon: Navigation },
    { status: 'delivered', label: 'Arrived', icon: MapPin },
  ];

  const currentIdx = ['requested', 'pickup', 'in_transit', 'delivered'].findIndex(s => s === parcel.status);

  return (
    <div className="bg-background-dark font-display text-white overflow-x-hidden min-h-screen flex flex-col relative max-w-md mx-auto w-full border-x shadow-2xl animate-in fade-in duration-1000 antialiased selection:bg-primary">
        <header className="fixed top-0 left-0 right-0 z-50 bg-background-dark/90 backdrop-blur-md border-b border-white/5">
            <div className="flex items-center px-6 py-4 justify-between">
                <Button variant="ghost" size="icon" className="rounded-full size-11 bg-white/5" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col items-center">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Protocol Tracking</span>
                    <h2 className="text-sm font-black uppercase tracking-widest mt-0.5">#{parcel.trackingId}</h2>
                </div>
                <Button variant="ghost" size="icon" className="rounded-full size-11 bg-white/5">
                    <Share size={18} />
                </Button>
            </div>
        </header>

        <div className="relative w-full h-[45vh] mt-0 overflow-hidden">
            <TrackingMap parcel={parcel} agent={agent} />
            <div className="absolute bottom-0 left-0 w-full h-32 bg-gradient-to-t from-background-dark via-background-dark/40 to-transparent z-10"></div>
        </div>

        <main className="relative z-20 -mt-20 px-6 pb-32 space-y-8 overflow-y-auto no-scrollbar">
            <div className="bg-card rounded-[2.5rem] p-1 border border-white/5 shadow-2xl backdrop-blur-xl">
                <div className="p-6 rounded-[2.2rem] bg-gradient-to-br from-[#2a1313] to-[#1a0c0c]">
                    <div className="flex items-end justify-between mb-8">
                        <div>
                            <div className="flex items-center gap-2 mb-2">
                                <span className="relative flex h-2.5 w-2.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
                                </span>
                                <p className="text-primary font-black text-[10px] uppercase tracking-[0.3em]">{parcel.status.replace('_', ' ')}</p>
                            </div>
                            <h2 className="text-4xl font-black tracking-tighter">12 mins</h2>
                            <p className="text-[9px] font-bold text-white/40 uppercase tracking-widest mt-1">Estimating distance to node</p>
                        </div>
                        <div className="text-right">
                            <p className="text-white font-black text-xl leading-none">11:42 AM</p>
                            <p className="text-[10px] text-white/40 font-bold uppercase tracking-widest mt-1.5">Est. Arrival</p>
                        </div>
                    </div>
                    
                    <div className="h-px w-full bg-white/5 mb-8"></div>
                    
                    <div className="flex items-center justify-between gap-4">
                        {agent ? (
                            <>
                                <div className="flex items-center gap-4 min-w-0">
                                     <div className="relative shrink-0">
                                        <Avatar className="size-16 border-2 border-primary p-0.5 shadow-xl">
                                            <AvatarImage src={agent.photoUrl} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary uppercase text-lg">{agent.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        {agent.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 size-6 border-4 border-background-dark shadow-lg" />}
                                    </div>
                                    <div className="flex flex-col min-w-0">
                                        <p className="text-white font-black text-base uppercase tracking-tighter truncate leading-none">{agent.firstName} {agent.lastName[0]}.</p>
                                        <div className="flex items-center gap-2 text-white/40 mt-2">
                                            <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[10px] font-black border border-amber-500/20">
                                                <Star className="size-3 fill-current" />
                                                <span>{agent.rating}</span>
                                            </div>
                                            <span className="text-[9px] font-black uppercase tracking-widest opacity-60">Elite Pilot</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Button size="icon" variant="outline" className="size-12 rounded-2xl bg-white/5 border-white/10 hover:bg-primary transition-all"><MessageSquare size={20}/></Button>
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
            </div>
            
            <section className="space-y-6">
                <div className="flex items-center justify-between px-1">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Mission Timeline</h3>
                    <ShieldCheck size={16} className="text-primary" />
                </div>
                
                <div className="bg-card rounded-[2.5rem] p-8 border border-white/5 shadow-2xl space-y-10 relative overflow-hidden">
                    {timeline.map((step, index) => {
                        const isActive = index <= currentIdx;
                        const StepIcon = step.icon;
                        return (
                            <div key={step.status} className={cn("flex gap-6 relative transition-all duration-700", !isActive && "opacity-20 grayscale-[0.5]")}>
                                {index < timeline.length - 1 && (
                                    <div className={cn("absolute left-[1.25rem] top-10 bottom-[-20px] w-px border-l-2 border-dashed z-0 transition-colors duration-1000", isActive ? "border-primary" : "border-white/10")}></div>
                                )}
                                <div className={cn("relative z-10 size-10 rounded-2xl flex items-center justify-center shrink-0 border-2 transition-all duration-700", isActive ? "bg-primary/10 border-primary text-primary shadow-xl shadow-primary/20 scale-110" : "bg-secondary border-white/10 text-muted-foreground")}>
                                    <StepIcon size={20} />
                                </div>
                                <div className="flex flex-1 min-w-0 pt-1">
                                    <div className="space-y-1">
                                        <p className={cn("text-base font-black uppercase tracking-tight leading-none", isActive ? "text-white" : "text-muted-foreground")}>{step.label}</p>
                                        <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground opacity-60">{isActive ? 'Synchronized with Hub' : 'System Pending'}</p>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>
            </section>

            <section className="bg-card rounded-[2rem] p-6 border border-white/5 shadow-sm flex items-center gap-6 group hover:border-primary/30 transition-all cursor-pointer overflow-hidden relative active:scale-[0.98]">
                <div className="size-16 rounded-[1.5rem] bg-secondary flex items-center justify-center shrink-0 border border-white/5 group-hover:bg-primary group-hover:text-white transition-all duration-700 shadow-inner">
                    <Box size={32} strokeWidth={1.5} className="group-hover:scale-110 transition-transform duration-700" />
                </div>
                <div className="flex-1 min-w-0">
                    <h4 className="font-black text-lg uppercase tracking-tighter truncate leading-none text-white">{parcel.itemName || 'Standard Asset'}</h4>
                    <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest mt-2">Weight: {parcel.packageWeight || 'N/A'} KG • Integrity Verified</p>
                </div>
                <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
            </section>

            <div className="pt-4 flex flex-col items-center gap-4 text-center opacity-40">
                <p className="text-[10px] font-black uppercase tracking-[0.4em] leading-relaxed">
                    Eatalyft Horizon Cluster Node: AM-04-LOG
                </p>
                <div className="flex items-center gap-6 grayscale">
                    <ShieldCheck size={16} />
                    <Activity size={16} />
                    <Zap size={16} />
                </div>
            </div>
        </main>
        
        <footer className="fixed bottom-0 left-0 right-0 w-full max-w-md mx-auto bg-background-dark/90 backdrop-blur-xl border-t border-white/5 p-6 z-50 shadow-[0_-20px_50px_rgba(0,0,0,0.5)]">
            <Button className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl text-xs uppercase tracking-[0.3em] shadow-2xl shadow-primary/30 flex items-center justify-center gap-3 active:scale-[0.98] transition-all group" asChild>
                <Link href="/signup">
                    <span>Initialize Your Account</span>
                    <ArrowRight className="size-5 group-hover:translate-x-1 transition-transform" />
                </Link>
            </Button>
        </footer>
    </div>
  );
}