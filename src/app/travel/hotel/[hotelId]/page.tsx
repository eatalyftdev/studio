'use client';

/**
 * @fileOverview Horizon High-Fidelity Hospitality Terminal.
 * Synchronized with the global property registry and room manifest.
 * Featuring the Horizon 2.0 glass-morphic design language.
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Star, 
    MapPin, 
    ShieldCheck, 
    Wifi, 
    Waves, 
    Car, 
    Utensils, 
    Tv, 
    Coffee, 
    Wind, 
    Activity, 
    ChevronRight, 
    CreditCard, 
    Clock,
    BedDouble,
    Plus,
    Minus,
    CheckCircle2,
    Sparkles,
    Share,
    Quote,
    Key,
    Smartphone,
    Lock,
    Navigation,
    LocateFixed,
    Dumbbell,
    CigaretteOff,
    User,
    Users
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import Image from 'next/image';
import { GoogleMap, DirectionsRenderer } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';

type Hotel = {
    id: string;
    name: string;
    address: string;
    category: string;
    rating: number;
    isVerified: boolean;
    status: string;
    location?: { latitude: number; longitude: number };
    photoUrl?: string;
    pricePerNight?: number;
    description?: string;
    amenities?: string[];
};

type Room = {
    id: string;
    name: string;
    description: string;
    price1: number;
    price2: number;
    beds: number;
    amenities: string[];
    accessType: 'card' | 'key' | 'digital' | 'code';
    imageUrls: string[];
    status: 'available' | 'maintenance' | 'occupied';
};

const amenityIcons: Record<string, any> = {
    wifi: Wifi,
    pool: Waves,
    parking: Car,
    restaurant: Utensils,
    ac: Wind,
    tv: Tv,
    minibar: Coffee,
    service: Activity,
    view: Sparkles,
    gym: Dumbbell,
    nonsmoking: CigaretteOff
};

const AMENITY_OPTIONS = [
    { id: 'wifi', label: 'Ultra-Fast WiFi', icon: Wifi },
    { id: 'pool', label: 'Premium Pool', icon: Waves },
    { id: 'parking', label: 'Secure Parking', icon: Car },
    { id: 'restaurant', label: 'Gourmet Dining', icon: Utensils },
    { id: 'gym', label: 'Elite Fitness', icon: Dumbbell },
    { id: 'nonsmoking', label: 'Non-Smoking', icon: CigaretteOff },
];

const mapContainerStyle = { width: '100%', height: '100%' };
const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
];

const defaultCenter = { lat: 4.04827, lng: 9.70428 };

export default function HotelDetailPage() {
    const params = useParams();
    const router = useRouter();
    const hotelId = params.hotelId as string;
    const firestore = useFirestore();
    const { user } = useUser();
    
    const [isDark, setIsDark] = useState(false);

    const { isLoaded, loadError } = useGoogleMaps();

    useEffect(() => {
        setIsDark(document.documentElement.classList.contains('dark'));
    }, []);

    // 1. Fetch Hospitality Hub Profile
    const hotelRef = useMemoFirebase(() => (firestore && hotelId) ? doc(firestore, 'hotels', hotelId) : null, [firestore, hotelId]);
    const { data: hotel, isLoading: isHotelLoading } = useDoc<Hotel>(hotelRef);

    // 2. Fetch Room Manifest
    const roomsQuery = useMemoFirebase(() => {
        if (!firestore || !hotelId) return null;
        return query(collection(firestore, 'rooms'), where('hotelId', '==', hotelId));
    }, [firestore, hotelId]);

    const { data: rooms, isLoading: areRoomsLoading } = useCollection<Room>(roomsQuery);

    if (isHotelLoading || areRoomsLoading || !isLoaded) return <LoadingSpinner />;
    if (!hotel) return <div className="p-20 text-center uppercase font-black opacity-20">Hub Node Offline</div>;

    const filteredRooms = rooms?.filter(r => r.id !== '_init') || [];
    const hotelPhoto = hotel.photoUrl || "https://picsum.photos/seed/hotel/1200/800";

    const handleBookRoom = (room: Room) => {
        router.push(`/checkout?type=Hotel&fare=${room.price1}&hotelId=${hotel.id}&roomId=${room.id}&name=${encodeURIComponent(hotel.name)}`);
    };

    return (
        <div className="min-h-screen bg-background text-foreground font-display selection:bg-primary selection:text-white pb-40 animate-in fade-in duration-1000">
            
            {/* Cinematic Hero Terminal */}
            <section className="relative h-[50vh] md:h-[60vh] w-full overflow-hidden">
                <Image 
                    src={hotelPhoto} 
                    alt={hotel.name} 
                    fill 
                    className="object-cover transition-transform [transition-duration:5000ms] hover:scale-105"
                    priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-background via-background/20 to-transparent"></div>
                
                <header className="absolute top-0 left-0 right-0 z-50 p-6 pt-12 flex items-center justify-between">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-black/20 backdrop-blur-md border border-white/10 text-white shadow-2xl active:scale-90 transition-all" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex gap-3">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-black/20 backdrop-blur-md border border-white/10 text-white shadow-2xl active:scale-90 transition-all">
                            <Share size={18} />
                        </Button>
                    </div>
                </header>

                <div className="absolute bottom-12 left-8 right-8 space-y-4">
                    <div className="flex items-center gap-3">
                        <Badge className="bg-primary text-white border-none font-black text-[9px] uppercase tracking-[0.2em] px-3 py-1 shadow-2xl">
                            <ShieldCheck size={12} className="mr-1.5" /> Verified Hub
                        </Badge>
                        <Badge variant="outline" className="bg-black/40 backdrop-blur-md border-white/10 text-white font-black text-[9px] uppercase tracking-widest px-3 h-6">
                            {hotel.category}
                        </Badge>
                    </div>
                    <div className="max-w-3xl space-y-2">
                        <h1 className="text-4xl md:text-7xl font-black uppercase tracking-tighter text-white leading-none drop-shadow-2xl">
                            {hotel.name}
                        </h1>
                        <p className="text-white/70 text-sm font-bold uppercase tracking-widest flex items-center gap-2 drop-shadow-xl">
                            <MapPin size={14} className="text-primary" />
                            {hotel.address}
                        </p>
                    </div>
                </div>
            </section>

            <main className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 p-8 md:p-12 items-start">
                
                {/* Information Manifest */}
                <aside className="lg:col-span-4 space-y-10">
                    <section className="bg-card/50 rounded-[3rem] p-8 border border-border/50 shadow-sm relative overflow-hidden group">
                        <div className="flex items-center justify-around">
                            <div className="text-center">
                                <div className="flex items-center justify-center gap-1.5 text-primary mb-1">
                                    <span className="text-3xl font-black tracking-tighter">{hotel.rating?.toFixed(1) || '4.9'}</span>
                                    <Star size={18} className="fill-current" />
                                </div>
                                <p className="text-[8px] font-black uppercase tracking-[0.3em] opacity-40">Grid Score</p>
                            </div>
                            <div className="w-px h-10 bg-border/50"></div>
                            <div className="text-center">
                                <div className="flex items-center justify-center gap-1.5 text-foreground mb-1">
                                    <span className="text-3xl font-black tracking-tighter">₣{hotel.pricePerNight?.toLocaleString() || '45k'}</span>
                                </div>
                                <p className="text-[8px] font-black uppercase tracking-[0.3em] opacity-40">Base Node</p>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-6">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Amenity Registry</h3>
                        <div className="grid grid-cols-2 gap-3">
                            {hotel.amenities?.map((id) => {
                                const amenity = AMENITY_OPTIONS.find(a => a.id === id) || { label: id, icon: Sparkles };
                                const Icon = amenityIcons[id.toLowerCase()] || Sparkles;
                                return (
                                    <div key={id} className="flex items-center gap-3 p-4 rounded-2xl bg-secondary/30 border border-border/50 hover:bg-background hover:border-primary/20 transition-all group">
                                        <div className="size-8 rounded-xl bg-background flex items-center justify-center text-primary border border-border/50 group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                                            <Icon size={16} />
                                        </div>
                                        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground group-hover:text-foreground">{amenity.label}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    <section className="space-y-4">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Node Location</h3>
                        <div className="h-64 rounded-[2.5rem] overflow-hidden border border-border/50 shadow-xl relative group">
                            <GoogleMap
                                mapContainerStyle={mapContainerStyle}
                                center={hotel.location ? { lat: hotel.location.latitude, lng: hotel.location.longitude } : defaultCenter}
                                zoom={15}
                                options={{ disableDefaultUI: true,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID', styles: isDark ? darkMapStyle : [] }}
                            >
                                {hotel.location && (
                                    <AdvancedMarker 
                                        position={{ lat: hotel.location.latitude, lng: hotel.location.longitude }} 
                                        icon={{ url: '/hotel-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }}
                                    />
                                )}
                            </GoogleMap>
                            <Button className="absolute bottom-4 right-4 h-10 rounded-xl bg-background/80 backdrop-blur-md text-primary font-black text-[9px] uppercase tracking-widest shadow-xl border border-border/50 gap-2">
                                <Navigation size={14} /> Open Navigation
                            </Button>
                        </div>
                    </section>
                </aside>

                {/* Room Manifest Content */}
                <div className="lg:col-span-8 space-y-12">
                    <section className="space-y-6">
                        <div className="flex justify-between items-end px-1">
                            <div className="space-y-1">
                                <h3 className="text-3xl font-black uppercase tracking-tighter leading-none">Room Architecture</h3>
                                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-60">Verified Inventory Nodes</p>
                            </div>
                            <Badge variant="outline" className="h-8 px-4 rounded-xl border-primary/20 text-primary font-black uppercase tracking-widest text-[9px] bg-primary/5">
                                {filteredRooms.length} Hubs Available
                            </Badge>
                        </div>

                        <div className="grid gap-8">
                            {filteredRooms.length > 0 ? filteredRooms.map((room) => (
                                <Card key={room.id} className="group overflow-hidden bg-card border-border/50 hover:border-primary/30 rounded-[3rem] transition-all duration-700 shadow-sm hover:shadow-2xl">
                                    <div className="flex flex-col md:flex-row">
                                        <div className="relative h-64 md:h-auto md:w-2/5 overflow-hidden shrink-0">
                                            <Image 
                                                src={room.imageUrls?.[0] || "https://picsum.photos/seed/room/600/400"} 
                                                alt={room.name} 
                                                fill 
                                                className="object-cover transition-transform [transition-duration:3000ms] group-hover:scale-110" 
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-r from-black/20 via-transparent to-transparent"></div>
                                            <div className="absolute top-6 left-6 flex flex-col gap-2">
                                                <Badge className="bg-background/90 backdrop-blur-md text-foreground border-none font-black text-[8px] uppercase px-3 h-6 shadow-xl flex items-center gap-1.5 w-fit">
                                                    <BedDouble size={12} className="text-primary" /> {room.beds} BEDS
                                                </Badge>
                                                <Badge className="bg-primary/90 backdrop-blur-md text-white border-none font-black text-[8px] uppercase px-3 h-6 shadow-xl w-fit">
                                                    {room.accessType} ACCESS
                                                </Badge>
                                            </div>
                                        </div>
                                        <CardContent className="p-8 md:p-10 flex-1 flex flex-col justify-between">
                                            <div className="space-y-4">
                                                <div className="flex justify-between items-start">
                                                    <h4 className="text-2xl font-black uppercase tracking-tighter text-foreground leading-none group-hover:text-primary transition-colors">{room.name}</h4>
                                                    <div className="text-right">
                                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Starts From</span>
                                                        <p className="text-2xl font-black text-primary tracking-tighter leading-none mt-1">₣{room.price1.toLocaleString()}</p>
                                                    </div>
                                                </div>
                                                <p className="text-xs font-medium text-muted-foreground leading-relaxed line-clamp-3 opacity-80 uppercase tracking-widest">{room.description}</p>
                                                <div className="flex flex-wrap gap-2 pt-2">
                                                    {room.amenities?.slice(0, 4).map(a => (
                                                        <Badge key={a} variant="secondary" className="bg-secondary/50 text-muted-foreground font-black text-[7px] uppercase h-5 px-2 border-none">
                                                            {a.replace(/_/g, ' ')}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            </div>
                                            <div className="mt-10 flex flex-col sm:flex-row items-center gap-4 border-t border-border/10 pt-8">
                                                <div className="flex-1 flex items-center gap-4 text-xs font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                                                    <div className="flex items-center gap-1.5"><User size={12}/> ₣{room.price1.toLocaleString()}</div>
                                                    <div className="size-1 rounded-full bg-border"></div>
                                                    <div className="flex items-center gap-1.5"><Users size={12}/> ₣{room.price2.toLocaleString()}</div>
                                                </div>
                                                <Button 
                                                    onClick={() => handleBookRoom(room)}
                                                    className="w-full sm:w-auto h-14 px-10 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[10px] shadow-xl shadow-primary/30 transition-all active:scale-95 flex items-center justify-between gap-6 group/btn"
                                                >
                                                    Initialize Booking
                                                    <ChevronRight size={18} className="transition-transform group-hover/btn:translate-x-1" />
                                                </Button>
                                            </div>
                                        </CardContent>
                                    </div>
                                </Card>
                            )) : (
                                <div className="py-40 text-center flex flex-col items-center justify-center p-10 border-2 border-dashed border-border/50 rounded-[3.5rem] bg-secondary/10 opacity-30 grayscale group hover:opacity-50 transition-all duration-700">
                                    <Activity size={64} className="text-muted-foreground mb-6" />
                                    <div className="space-y-2">
                                        <h3 className="text-2xl font-black uppercase tracking-tighter">Manifest Quiescent</h3>
                                        <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[250px] mx-auto leading-relaxed">
                                            No active room nodes identified for this establishment in the registry.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            </main>

            {/* Platform Integrity Guard */}
            <div className="fixed bottom-24 left-0 right-0 flex justify-center pointer-events-none px-6 z-40">
                <div className="bg-background/80 backdrop-blur-xl border border-border/50 rounded-full px-6 py-2.5 pointer-events-auto flex items-center gap-4 shadow-2xl shadow-black/10 transition-all duration-700">
                    <div className="flex items-center gap-2">
                        <ShieldCheck size={14} className="text-primary" />
                        <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Audit Node: AM-04</span>
                    </div>
                    <div className="w-px h-3 bg-border"></div>
                    <div className="flex items-center gap-2">
                        <Activity size={14} className="text-primary animate-pulse" />
                        <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Manifest Sync Active</span>
                    </div>
                </div>
            </div>

            <BottomNav />
        </div>
    );
}
