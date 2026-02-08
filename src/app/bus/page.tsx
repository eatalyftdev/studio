'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
    ArrowLeft, 
    Bus, 
    Search, 
    MapPin, 
    Clock, 
    ChevronRight, 
    ArrowRightLeft, 
    Shield, 
    Sparkles, 
    History,
    SlidersHorizontal,
    Bell,
    Building2,
    Zap,
    ChevronDown,
    X,
    LocateFixed,
    ArrowRight
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import BottomNav from '@/components/bottom-nav';
import { useGeolocation } from '@/hooks/use-geolocation';
import { format } from 'date-fns';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Trip = {
    id: string;
    agencyId: string;
    origin: string;
    destination: string;
    price: number;
    occupancy: number;
    totalSeats: number;
    status: string;
    departureAt: any;
    busNumber?: string;
    busClass?: 'classic' | 'vip';
};

const MAJOR_HUBS = [
    'Douala (Littoral)',
    'Yaoundé (Centre)',
    'Bafoussam (West)',
    'Kribi (South)',
    'Bamenda (North West)',
    'Limbe (South West)',
    'Garoua (North)'
];

/**
 * Resolves agency name from ID for the manifest
 */
const AgencyBadge = ({ agencyId }: { agencyId: string }) => {
    const firestore = useFirestore();
    const [name, setName] = useState('...');

    useEffect(() => {
        if (!firestore || !agencyId) return;
        const fetchAgency = async () => {
            const ref = doc(firestore, 'agencies', agencyId);
            const snap = await getDoc(ref);
            if (snap.exists()) setName(snap.data().name);
            else setName('Carrier Partner');
        };
        fetchAgency();
    }, [firestore, agencyId]);

    return (
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-secondary/50 border border-border/50">
            <Building2 size={10} className="text-primary" />
            <span className="text-[9px] font-black text-foreground uppercase tracking-widest truncate max-w-[100px]">
                {name}
            </span>
        </div>
    );
};

export default function BusDiscoveryPage() {
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { location } = useGeolocation();
    const [searchQuery, setSearchQuery] = useState('');
    const [userCity, setUserCity] = useState('Detecting Hub...');
    const [isDetecting, setIsDetecting] = useState(true);
    const [isManualSelection, setIsManualSelection] = useState(false);

    // Fetch live trips
    const tripsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(
            collection(firestore, 'trips'),
            where('status', 'in', ['scheduled', 'boarding']),
            orderBy('departureAt', 'asc')
        );
    }, [firestore]);

    const { data: rawTrips, isLoading: isTripsLoading } = useCollection<Trip>(tripsQuery);

    useEffect(() => {
        if (!isUserLoading && !user) {
            router.push('/login');
        }
    }, [user, isUserLoading, router]);

    // Robust city detection from coordinates
    useEffect(() => {
        if (location && window.google && !isManualSelection) {
            const geocoder = new window.google.maps.Geocoder();
            geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
                if (status === 'OK' && results && results[0]) {
                    const cityComponent = results[0].address_components.find(c => 
                        c.types.includes('locality') || 
                        c.types.includes('administrative_area_level_2')
                    );
                    if (cityComponent) {
                        // Find matching major hub or set default
                        const matchedHub = MAJOR_HUBS.find(h => h.toLowerCase().includes(cityComponent.long_name.toLowerCase()));
                        setUserCity(matchedHub || cityComponent.long_name);
                    } else {
                        setUserCity('Douala (Littoral)');
                    }
                } else {
                    setUserCity('Douala (Littoral)');
                }
                setIsDetecting(false);
            });
        } else if (!isUserLoading && !isManualSelection) {
            const timer = setTimeout(() => {
                if (userCity === 'Detecting Hub...') {
                    setUserCity('Douala (Littoral)');
                    setIsDetecting(false);
                }
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [location, isUserLoading, userCity, isManualSelection]);

    const filteredTrips = useMemo(() => {
        if (!rawTrips) return [];
        return rawTrips.filter(trip => {
            if (trip.id === '_init') return false;
            const search = searchQuery.toLowerCase();
            return (
                trip.origin.toLowerCase().includes(search) ||
                trip.destination.toLowerCase().includes(search) ||
                trip.busNumber?.toLowerCase().includes(search)
            );
        });
    }, [rawTrips, searchQuery]);

    const manifestation = useMemo(() => {
        const currentCityShort = userCity.split(' ')[0].toLowerCase();
        const matching = filteredTrips.filter(t => t.origin.toLowerCase().includes(currentCityShort));
        const others = filteredTrips.filter(t => !t.origin.toLowerCase().includes(currentCityShort));
        return { matching, others };
    }, [filteredTrips, userCity]);

    const handleHubChange = (city: string) => {
        setUserCity(city);
        setIsManualSelection(true);
        setIsDetecting(false);
    };

    if (isUserLoading || isTripsLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-screen flex-col bg-background font-display max-w-md mx-auto w-full border-x shadow-2xl animate-in fade-in duration-1000 pb-32">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border/50 px-6 pt-12 pb-4">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.push('/dashboard')}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <h1 className="text-sm font-black uppercase tracking-[0.2em]">Inter-City Hub</h1>
                            
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <div className="group flex cursor-pointer items-center gap-1.5 mt-0.5 overflow-hidden">
                                        <span className={cn(
                                            "size-1.5 rounded-full shrink-0",
                                            isDetecting ? "bg-amber-500 animate-pulse" : (isManualSelection ? "bg-blue-500" : "bg-green-500")
                                        )}></span>
                                        <span className="text-[9px] font-black text-primary uppercase tracking-widest truncate max-w-[150px]">
                                            {userCity}
                                        </span>
                                        <ChevronDown className="size-3 text-muted-foreground group-hover:text-primary transition-transform group-hover:translate-y-0.5" />
                                    </div>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start" className="w-56 rounded-2xl p-2 border-border/50 shadow-2xl">
                                    <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest px-3 py-2 text-muted-foreground">Select Departure Hub</DropdownMenuLabel>
                                    <DropdownMenuSeparator className="opacity-50" />
                                    {MAJOR_HUBS.map(hub => (
                                        <DropdownMenuItem 
                                            key={hub} 
                                            onSelect={() => handleHubChange(hub)}
                                            className={cn(
                                                "rounded-xl py-2.5 px-3 font-bold text-xs uppercase cursor-pointer",
                                                userCity === hub ? "bg-primary/10 text-primary" : "hover:bg-secondary"
                                            )}
                                        >
                                            <MapPin size={14} className="mr-2 opacity-40" />
                                            {hub}
                                        </DropdownMenuItem>
                                    ))}
                                    <DropdownMenuSeparator className="opacity-50" />
                                    <DropdownMenuItem onSelect={() => { setIsManualSelection(false); setIsDetecting(true); setUserCity('Detecting Hub...'); }} className="rounded-xl py-2.5 px-3 font-black text-[9px] uppercase tracking-widest text-blue-500 cursor-pointer">
                                        <LocateFixed size={14} className="mr-2" />
                                        Reset to GPS Node
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" asChild>
                        <Link href="/profile/history">
                            <History size={20} />
                        </Link>
                    </Button>
                </div>

                <div className="relative group">
                    <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" size={18} />
                    <Input 
                        className="h-14 pl-12 pr-12 rounded-2xl bg-secondary/50 border-none shadow-inner font-bold uppercase tracking-widest text-[10px] focus-visible:ring-primary/20" 
                        placeholder="Search destination, agency, or ID..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                        <button onClick={() => setSearchQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                            <X size={16} />
                        </button>
                    )}
                </div>
            </header>

            <main className="flex-1 p-6 space-y-10 overflow-y-auto no-scrollbar">
                
                {/* Featured Rewards */}
                <section className="bg-primary rounded-[2rem] p-8 text-white relative overflow-hidden group shadow-2xl shadow-primary/20">
                    <div className="absolute top-0 right-0 p-8 opacity-10 rotate-12 transition-transform group-hover:scale-110">
                        <Sparkles size={160} />
                    </div>
                    <div className="relative z-10 space-y-4">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 border border-white/30 text-[9px] font-black uppercase tracking-widest">
                            Limited Strategy
                        </div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter leading-none">VIP <br/> UPGRADE</h2>
                        <p className="text-sm font-medium text-white/80 leading-relaxed max-w-[200px]">
                            Redeem Star Points for a seat in the executive VIP node and convert your loyalty into travel credit.
                        </p>
                        <Button variant="secondary" className="bg-white text-primary font-black uppercase tracking-widest text-[10px] h-10 px-6 rounded-xl shadow-lg" asChild>
                            <Link href="/profile/wallet">Apply Rewards</Link>
                        </Button>
                    </div>
                </section>

                {/* Local Departures */}
                <section className="space-y-6">
                    <div className="flex items-center justify-between mb-6 px-1">
                        <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em]">Departing from {userCity.split(' ')[0]}</h3>
                        <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary animate-pulse">Proximity Hub</Badge>
                    </div>

                    <div className="flex flex-col gap-4">
                        {manifestation.matching.length > 0 ? manifestation.matching.map(trip => (
                            <TripManifestCard key={trip.id} trip={trip} />
                        )) : (
                            <div className="py-12 text-center flex flex-col items-center gap-4 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem]">
                                <MapPin size={32} className="text-muted-foreground" />
                                <p className="text-[10px] font-bold uppercase tracking-widest max-w-[180px] mx-auto">No missions matching your search originating from this hub.</p>
                            </div>
                        )}
                    </div>
                </section>

                {/* Global Corridors */}
                {manifestation.others.length > 0 && (
                    <section className="space-y-6">
                        <div className="flex items-center justify-between px-1">
                            <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em]">Global Corridors</h3>
                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-40">All Agencies</span>
                        </div>

                        <div className="flex flex-col gap-4">
                            {manifestation.others.map(trip => (
                                <TripManifestCard key={trip.id} trip={trip} />
                            ))}
                        </div>
                    </section>
                )}

                {filteredTrips.length === 0 && (
                    <div className="py-24 text-center flex flex-col items-center gap-6 opacity-30 grayscale">
                        <Bus size={64} className="text-muted-foreground" />
                        <div className="space-y-2">
                            <h3 className="text-xl font-black uppercase tracking-tighter">No Hubs Active</h3>
                            <p className="text-xs font-bold uppercase tracking-widest max-w-xs mx-auto">Try adjusting your search criteria or selecting a different departure node.</p>
                        </div>
                    </div>
                )}
            </main>

            <BottomNav />
        </div>
    );
}

function TripManifestCard({ trip }: { trip: Trip }) {
    const dateVal = trip.departureAt?.toDate ? trip.departureAt.toDate() : new Date();
    const isVip = trip.busClass === 'vip';
    const occupancyPercent = (trip.occupancy / trip.totalSeats) * 100;

    return (
        <Link href={`/bus/${trip.id}/book`} className="group relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 rounded-[2rem] p-6 shadow-sm hover:shadow-xl active:scale-[0.98] overflow-hidden">
            <div className="flex justify-between items-start mb-6">
                <div className="flex items-center gap-4">
                    <div className={cn(
                        "size-12 rounded-2xl flex items-center justify-center transition-all duration-500 shadow-sm",
                        isVip ? "bg-amber-500/10 text-amber-600" : "bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white"
                    )}>
                        <Bus size={24} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <span className="text-lg font-black uppercase tracking-tighter truncate">{trip.origin.split(' ')[0]}</span>
                            <ArrowRightLeft className="size-3 text-muted-foreground opacity-40 shrink-0" />
                            <span className="text-lg font-black uppercase tracking-tighter text-primary truncate">{trip.destination.split(' ')[0]}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{format(dateVal, 'MMM dd')} • {format(dateVal, 'p')}</span>
                            {isVip && <Badge className="h-4 px-1.5 bg-amber-500 text-white border-none text-[8px] font-black uppercase shadow-sm">VIP Tier</Badge>}
                        </div>
                    </div>
                </div>
                <div className="text-right">
                    <p className="text-xl font-black tracking-tighter">₣{trip.price.toLocaleString()}</p>
                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">Per Seat</p>
                </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-border/10 gap-4">
                <div className="flex items-center gap-3">
                    <AgencyBadge agencyId={trip.agencyId} />
                    <div className="flex items-center gap-1 text-[9px] font-black text-muted-foreground uppercase tracking-tighter opacity-60">
                        <Zap size={10} className="text-primary" />
                        #{trip.busNumber || 'TBD'}
                    </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <div className="flex flex-col items-end mr-2">
                        <span className="text-[8px] font-black text-muted-foreground uppercase opacity-40">{trip.totalSeats - trip.occupancy} Left</span>
                        <div className="w-16 h-1 bg-secondary rounded-full mt-1 overflow-hidden">
                            <div 
                                className={cn("h-full transition-all duration-1000", occupancyPercent > 80 ? "bg-primary" : "bg-green-500")} 
                                style={{ width: `${occupancyPercent}%` }}
                            ></div>
                        </div>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                </div>
            </div>
            
            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </Link>
    );
}
