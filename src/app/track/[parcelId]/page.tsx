'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore } from '@/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Share, MapPin, Clock, Package, ShieldCheck, CheckCircle2, Navigation, User, Phone, MessageSquare, Star } from 'lucide-react';
import { GoogleMap, useLoadScript, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';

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

function ParcelTrackingMap({ parcel, agent }: { parcel: Parcel, agent: Agent | null }) {
    const [directionsResponse, setDirectionsResponse] = React.useState<google.maps.DirectionsResult | null>(null);
    const mapRef = React.useRef<google.maps.Map | null>(null);

    React.useEffect(() => {
        if (!window.google || !parcel.pickupCoords || !parcel.dropoffCoords) return;
        const directionsService = new google.maps.DirectionsService();
        directionsService.route({
            origin: parcel.pickupCoords,
            destination: parcel.dropoffCoords,
            travelMode: google.maps.TravelMode.DRIVING,
        }, (result, status) => {
            if (status === google.maps.DirectionsStatus.OK && result) setDirectionsResponse(result);
        });
    }, [parcel.pickupCoords, parcel.dropoffCoords]);

    return (
        <GoogleMap mapContainerStyle={mapContainerStyle} center={parcel.pickupCoords || { lat: 0, lng: 0 }} zoom={12} options={mapOptions}>
            {directionsResponse && <DirectionsRenderer directions={directionsResponse} options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#f20d0d', strokeWeight: 5, strokeOpacity: 0.8 } }} />}
            {agent?.currentLocation && <MarkerF position={{ lat: agent.currentLocation.latitude, lng: agent.currentLocation.longitude }} icon={{ url: '/car-icon.svg', scaledSize: new window.google.maps.Size(40, 40), anchor: new window.google.maps.Point(20, 20) }} />}
            {parcel.dropoffCoords && <MarkerF position={parcel.dropoffCoords} icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(40, 40), anchor: new window.google.maps.Point(20, 40) }} />}
        </GoogleMap>
    );
}

export default function PublicParcelTrackingPage() {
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
    const unsubscribeParcel = onSnapshot(doc(firestore, 'parcels', parcelId), (docSnap) => {
        if (docSnap.exists()) {
            const parcelData = { id: docSnap.id, ...docSnap.data() } as Parcel;
            setParcel(parcelData);
            if (parcelData.agentId) {
                onSnapshot(doc(firestore, 'agents', parcelData.agentId), (agentSnap) => {
                    if (agentSnap.exists()) setAgent({ id: agentSnap.id, ...agentSnap.data() } as Agent);
                    setIsLoading(false);
                });
            } else setIsLoading(false);
        } else {
            setIsLoading(false);
            toast({ variant: 'destructive', title: 'Mission Not Found' });
        }
    });
    return () => unsubscribeParcel();
  }, [firestore, parcelId]);
  
  if (isLoading || !isLoaded) return <LoadingSpinner />;
  if (!parcel) return <div className="p-20 text-center uppercase font-black opacity-20">Record Severed</div>;

  const timelineSteps = [
    { status: 'requested', label: 'Manifest Created', icon: CheckCircle2 },
    { status: 'pickup', label: 'Asset Picked Up', icon: Clock },
    { status: 'in_transit', label: 'In Corridor', icon: Navigation },
    { status: 'delivered', label: 'At Destination', icon: MapPin },
  ];

  const currentStatusIndex = ['requested', 'pickup', 'in_transit', 'delivered'].findIndex(status => status === parcel.status);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground font-display max-w-md mx-auto w-full border-x shadow-2xl animate-in fade-in duration-1000 pb-32">
        <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md border-b border-border/50 px-6 py-4 flex items-center justify-between">
            <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col items-center">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Logistics Protocol</span>
                <h1 className="text-sm font-black uppercase tracking-widest">#{parcel.trackingId}</h1>
            </div>
            <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50">
                <Share size={18} />
            </Button>
        </header>

        <div className="relative w-full h-[45vh] overflow-hidden">
            <ParcelTrackingMap parcel={parcel} agent={agent} />
            <div className="absolute bottom-0 left-0 w-full h-24 bg-gradient-to-t from-background to-transparent z-10"></div>
        </div>

        <main className="relative z-20 -mt-16 px-6 space-y-8">
            <div className="bg-card rounded-[2.5rem] p-1 border border-border/50 shadow-2xl backdrop-blur-xl">
                <div className="p-6 rounded-[2.2rem] bg-secondary/30">
                    <div className="flex items-end justify-between mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-2">
                                <span className="relative flex h-2.5 w-2.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
                                </span>
                                <p className="text-primary font-black text-[10px] uppercase tracking-[0.2em]">{parcel.status.replace('_', ' ')}</p>
                            </div>
                            <h2 className="text-4xl font-black tracking-tighter">12 mins</h2>
                        </div>
                        <div className="text-right">
                            <p className="text-foreground font-black text-lg">11:42 AM</p>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Est. Arrival</p>
                        </div>
                    </div>
                    
                    <div className="h-px w-full bg-border/50 mb-6"></div>
                    
                    <div className="flex items-center justify-between gap-4">
                        {agent ? (
                            <>
                                <div className="flex items-center gap-4 min-w-0">
                                     <div className="relative shrink-0">
                                        <Avatar className="size-14 border-2 border-primary/20 p-0.5">
                                            <AvatarImage src={agent.photoUrl} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary">{agent.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        {agent.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 size-5 border-4 border-background" />}
                                    </div>
                                    <div className="flex flex-col min-w-0">
                                        <p className="font-black text-sm uppercase tracking-tighter truncate">{agent.firstName} {agent.lastName[0]}.</p>
                                        <div className="flex items-center gap-1.5 text-muted-foreground mt-1">
                                            <div className="flex items-center gap-0.5 bg-amber-500/10 text-amber-500 px-1.5 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20">
                                                <Star className="size-2.5 fill-current" />
                                                <span>{agent.rating}</span>
                                            </div>
                                            <span className="text-[10px] font-bold uppercase tracking-widest opacity-60">Fleet Agent</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Button size="icon" variant="outline" className="size-11 rounded-2xl bg-background border-border/50 hover:bg-secondary"><MessageSquare size={18}/></Button>
                                    <Button size="icon" className="size-11 rounded-2xl shadow-lg shadow-primary/20"><Phone size={18}/></Button>
                                </div>
                            </>
                        ) : (
                           <div className="flex items-center gap-3 animate-pulse opacity-40">
                               <div className="size-12 rounded-2xl bg-secondary"></div>
                               <p className="text-[10px] font-black uppercase tracking-[0.2em]">Connecting to Node...</p>
                           </div>
                        )}
                    </div>
                </div>
            </div>
            
            <section className="space-y-6">
                <div className="flex items-center justify-between px-1">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Mission Timeline</h3>
                    <ShieldCheck size={14} className="text-primary" />
                </div>
                
                <div className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-sm space-y-10">
                    {timelineSteps.map((step, index) => {
                        const isActive = index <= currentStatusIndex;
                        const StepIcon = step.icon;
                        return (
                            <div key={step.status} className={cn("flex gap-6 relative", !isActive && "opacity-30 grayscale-[0.5]")}>
                                {index < timelineSteps.length - 1 && (
                                    <div className={cn("absolute left-5 top-10 bottom-[-20px] w-0.5 border-l-2 border-dashed z-0", isActive ? "border-primary" : "border-border/50")}></div>
                                )}
                                <div className={cn("relative z-10 size-10 rounded-2xl flex items-center justify-center shrink-0 border-2 transition-all duration-700", isActive ? "bg-primary/10 border-primary text-primary shadow-xl shadow-primary/10" : "bg-secondary border-border/50 text-muted-foreground")}>
                                    <StepIcon size={18} />
                                </div>
                                <div className="flex-1 min-w-0 pt-1">
                                    <p className={cn("text-sm font-black uppercase tracking-tighter", isActive ? "text-foreground" : "text-muted-foreground")}>{step.label}</p>
                                    <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mt-1">{isActive ? 'Synchronized' : 'Node Pending'}</p>
                                </div>
                            </div>
                        )
                    })}
                </div>
            </section>

            <section className="bg-card rounded-[2rem] p-6 border border-border/50 shadow-sm flex items-center gap-5 group hover:border-primary/30 transition-all cursor-pointer overflow-hidden">
                <div className="size-16 rounded-[1.5rem] bg-secondary flex items-center justify-center shrink-0 border border-border/50 group-hover:bg-primary/10 transition-colors duration-700">
                    <Package className="size-8 text-muted-foreground group-hover:text-primary transition-colors duration-700" />
                </div>
                <div className="flex-1 min-w-0">
                    <h4 className="font-black text-lg uppercase tracking-tighter truncate leading-none">{parcel.itemName || 'Standard Asset'}</h4>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-2">Weight: {parcel.packageWeight || 'N/A'} KG • ID Verified</p>
                </div>
                <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
            </section>
        </main>
    </div>
  );
}