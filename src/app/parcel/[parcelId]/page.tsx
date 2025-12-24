
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDoc, useFirestore, useUser } from '@/firebase';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Share, Link as LinkIcon, HelpCircle } from 'lucide-react';
import { GoogleMap, useLoadScript, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';

type Parcel = {
  id: string;
  trackingId: string;
  pickupLocation: string;
  dropoffLocation: string;
  price: number;
  status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled';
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
            mapRef.current.fitBounds(bounds, 100); // 100px padding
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
                    title="Your Location"
                />
            )}
        </GoogleMap>
    );
}

function ParcelTrackingPageContent() {
  const router = useRouter();
  const params = useParams();
  const parcelId = params.parcelId as string;
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!firestore || !parcelId) return;

    const parcelRef = doc(firestore, 'parcels', parcelId);

    const unsubscribeParcel = onSnapshot(parcelRef, (docSnap) => {
        if (docSnap.exists()) {
            const parcelData = { id: docSnap.id, ...docSnap.data() } as Parcel;
            setParcel(parcelData);

            if (parcelData.agentId && (!agent || agent.id !== parcelData.agentId)) {
                const agentRef = doc(firestore, 'agents', parcelData.agentId);
                const unsubscribeAgent = onSnapshot(agentRef, (agentSnap) => {
                    if (agentSnap.exists()) {
                        setAgent({ id: agentSnap.id, ...agentSnap.data() } as Agent);
                    }
                    setIsLoading(false);
                });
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
  }, [firestore, parcelId, agent]);
  
  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/track/${parcelId}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Track Your Eatalyft Parcel',
          text: `Track your package with ID #${parcel?.trackingId} here:`,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast({
          title: 'Link Copied!',
          description: 'The tracking link has been copied to your clipboard.',
        });
      }
    } catch (error) {
      console.error('Error sharing:', error);
       await navigator.clipboard.writeText(shareUrl);
       toast({
          title: 'Link Copied!',
          description: 'The tracking link has been copied to your clipboard.',
        });
    }
  };

  if (isLoading || isUserLoading) {
    return <LoadingSpinner />;
  }
  
  if (!user || (parcel && parcel.userId !== user.uid)) {
     return (
        <div className="flex h-screen flex-col items-center justify-center p-4 text-center">
            <h2 className="text-xl font-bold">Access Denied</h2>
            <p className="text-muted-foreground">You do not have permission to view this page.</p>
            <Button onClick={() => router.push('/')} className="mt-4">Go Home</Button>
        </div>
     );
  }

  if (!parcel) {
    return (
      <div className="flex h-screen flex-col items-center justify-center p-4 text-center">
        <h2 className="text-xl font-bold">Parcel Not Found</h2>
        <p className="text-muted-foreground">The delivery you're looking for doesn't exist or has been removed.</p>
        <Button onClick={() => router.back()} className="mt-4">Go Back</Button>
      </div>
    );
  }

  const agentImage = agent?.photoUrl || 'https://via.placeholder.com/150';
  const itemImage = 'https://via.placeholder.com/150';

  const currentStatusIndex = ['requested', 'pickup', 'in_transit', 'delivered'].findIndex(status => status === parcel.status);
  
  const timelineSteps = [
    { status: 'requested', label: 'Order Placed', icon: 'check_circle' },
    { status: 'pickup', label: 'Package Picked Up', icon: 'check_circle' },
    { status: 'in_transit', label: 'Out for Delivery', icon: 'local_shipping' },
    { status: 'delivered', label: 'Arriving Soon', icon: 'location_on' },
  ];

  return (
    <div className="bg-background-dark font-display text-white overflow-x-hidden min-h-screen flex flex-col relative">
        <header className="fixed top-0 left-0 right-0 z-50 bg-background-dark/80 backdrop-blur-md border-b border-white/5">
            <div className="flex items-center px-4 py-3 justify-between">
                <button className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-white/10 transition-colors" onClick={() => router.back()}>
                    <ArrowLeft />
                </button>
                <h2 className="text-lg font-bold leading-tight tracking-[-0.015em] flex-1 text-center">Track Order</h2>
                <button onClick={handleShare} className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-white/10 transition-colors">
                    <Share />
                </button>
            </div>
        </header>

        <div className="relative w-full h-[45vh] mt-0">
            <ParcelTrackingMap parcel={parcel} agent={agent} />
            <div className="absolute bottom-0 left-0 w-full h-24 bg-gradient-to-t from-background-dark to-transparent z-10"></div>
        </div>

        <main className="relative z-20 -mt-16 px-4 pb-32 flex flex-col gap-5">
            <div className="rounded-xl bg-surface-dark p-1 shadow-xl border border-white/5 backdrop-blur-xl">
                <div className="p-4 rounded-lg bg-gradient-to-br from-[#2a1212] to-[#1a0a0a]">
                    <div className="flex items-end justify-between mb-4">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <span className="relative flex h-2.5 w-2.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
                                </span>
                                <p className="text-primary font-bold text-xs uppercase tracking-wider">{parcel.status.replace('_', ' ')}</p>
                            </div>
                            <div className="flex items-baseline gap-2">
                                <h1 className="text-3xl font-bold leading-none tracking-tight text-white">12 mins</h1>
                                <span className="text-sm text-gray-400 font-medium">to arrival</span>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-white font-bold leading-tight">11:00 AM</p>
                            <p className="text-xs text-gray-400 uppercase tracking-wide">Estimated</p>
                        </div>
                    </div>
                    <div className="h-px w-full bg-white/10 mb-4"></div>
                     <div className="flex items-center justify-between gap-2">
                        {agent ? (
                            <>
                                <div className="flex items-center gap-3 overflow-hidden">
                                     <div className="size-11 shrink-0 rounded-full bg-white/10 bg-cover bg-center border border-white/10 relative" style={{backgroundImage: `url("${agentImage}")`}}>
                                        <div className="absolute -bottom-1 -right-1 bg-surface-dark rounded-full p-[2px] border border-white/10">
                                            <span className="material-symbols-outlined text-[14px] text-primary block">local_shipping</span>
                                        </div>
                                    </div>
                                    <div className="flex flex-col min-w-0">
                                        <p className="text-white font-bold text-sm truncate">{agent.firstName} {agent.lastName.charAt(0)}.</p>
                                        <div className="flex items-center gap-1 text-gray-400 truncate">
                                            <span className="material-symbols-outlined text-[12px] text-amber-500 fill-current">star</span>
                                            <span className="text-xs font-medium">{agent.rating} Agent</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <button className="size-10 flex items-center justify-center rounded-full bg-white/10 text-gray-300 hover:bg-white/20 transition-colors">
                                        <span className="material-symbols-outlined text-[20px]">chat</span>
                                    </button>
                                    <button className="h-10 pl-3 pr-4 rounded-full bg-primary hover:bg-red-600 text-white flex items-center gap-2 shadow-lg shadow-primary/20 transition-all active:scale-95">
                                        <span className="material-symbols-outlined text-[20px]">call</span>
                                        <span className="text-sm font-bold">Call Agent</span>
                                    </button>
                                </div>
                            </>
                        ) : (
                           <p className="text-sm text-gray-400">Waiting for agent assignment...</p>
                        )}
                    </div>
                </div>
            </div>
            
            <div className="flex items-center justify-between pt-2">
                <h3 className="text-xl font-bold text-white">Tracking Timeline</h3>
                <span className="text-xs font-mono text-gray-400 bg-white/5 px-2 py-1 rounded">ID: #{parcel.trackingId}</span>
            </div>
            
             <div className="bg-surface-dark rounded-xl p-5 border border-white/5">
                <div className="grid grid-cols-[32px_1fr] gap-x-4">
                    {timelineSteps.map((step, index) => (
                        <React.Fragment key={step.status}>
                            <div className="flex flex-col items-center gap-1 relative">
                                <div className={cn("z-10 bg-surface-dark rounded-full", index <= currentStatusIndex ? 'text-primary' : 'text-gray-600')}>
                                    <span className="material-symbols-outlined text-[24px]">{step.icon}</span>
                                </div>
                                {index < timelineSteps.length - 1 && (
                                    <div className={cn("w-[2px] h-full absolute top-3 left-1/2 -translate-x-1/2 -z-0", index < currentStatusIndex ? 'bg-primary' : 'bg-white/10')}></div>
                                )}
                            </div>
                            <div className={cn("flex flex-col pb-6", index > currentStatusIndex && 'opacity-50')}>
                                <p className={cn("text-base font-medium leading-none", index === currentStatusIndex ? 'text-primary font-bold' : 'text-white')}>{step.label}</p>
                                <p className="text-gray-400 text-sm mt-1">{index === currentStatusIndex ? 'In Progress' : (index < currentStatusIndex ? 'Completed' : 'Pending')}</p>
                            </div>
                        </React.Fragment>
                    ))}
                </div>
            </div>

            <div className="bg-surface-dark rounded-xl p-4 border border-white/5 flex items-center gap-4">
                <div className="size-16 rounded-lg bg-white/5 bg-cover bg-center shrink-0 border border-white/10" style={{backgroundImage: `url("${itemImage}")`}}></div>
                <div className="flex-1">
                    <h4 className="text-white font-bold text-lg">{parcel.itemName || 'Parcel'}</h4>
                    <p className="text-gray-400 text-sm">{parcel.itemDescription || `Weight: ${parcel.packageWeight}kg`}</p>
                </div>
                <button className="text-primary text-sm font-bold px-3 py-2 hover:bg-primary/10 rounded-lg transition-colors">
                 Details
                </button>
            </div>
        </main>
        
        <div className="fixed bottom-0 left-0 w-full bg-background-dark border-t border-white/5 p-4 z-40 pb-8">
            <div className="flex gap-3 max-w-lg mx-auto">
                <Button asChild variant="outline" className="flex-1 h-12 rounded-xl border-white/10 bg-transparent text-white font-medium hover:bg-white/5 transition-colors flex items-center justify-center gap-2">
                    <Link href="/contact">
                      <HelpCircle className="h-5 w-5"/>
                      Support
                    </Link>
                </Button>
            </div>
        </div>
    </div>
  );
}

export default function ParcelTrackingPage() {
    const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

    const { isLoaded, loadError } = useLoadScript({
        googleMapsApiKey: googleMapsApiKey || '',
        libraries,
    });

    if (loadError) return <div className="text-center p-4">Error loading map</div>;
    if (!isLoaded) return <LoadingSpinner />;

    return <ParcelTrackingPageContent />;
}
