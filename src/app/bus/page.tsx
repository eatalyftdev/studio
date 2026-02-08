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
    ChevronDown, 
    X,
    ArrowRightLeft,
    Building2,
    History,
    Sparkles,
    ArrowRight,
    Map,
    Clock,
    Users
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
    'Garoua (North)',
    'Maroua (Far North)',
    'Ngaoundéré (Adamawa)',
    'Bertoua (East)',
    'Ebolowa (South)'
];

const AgencyBadge = ({ agencyId }: { agencyId: string }) => {
    const firestore = useFirestore();
    const [name, setName] = useState('...');

    useEffect(() => {
        if (!firestore || !agencyId) return;
        getDoc(doc(firestore, 'agencies', agencyId)).then(snap => {
            if (snap.exists()) setName(snap.data().name);
            else setName('Carrier Partner');
        }).catch(() => setName('Carrier Partner'));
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
    const [selectedHub, setSelectedHub] = useState('Douala (Littoral)');
    const [isDetecting, setIsDetecting] = useState(true);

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
        if (!isUserLoading && !user) router.push('/login');
    }, [user, isUserLoading, router]);

    useEffect(() => {
        if (location && window.google) {
            const geocoder = new window.google.maps.Geocoder();
            geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
                if (status === 'OK' && results && results[0]) {
                    const cityComp = results[0].address_components.find(c => c.types.includes('locality'));
                    if (cityComp) {
                        const hub = MAJOR_HUBS.find(h => h.toLowerCase().includes(cityComp.long_name.toLowerCase()));
                        if (hub) setSelectedHub(hub);
                    }
                }
                setIsDetecting(false);
            });
        } else if (!isUserLoading) {
            setIsDetecting(false);
        }
    }, [location, isUserLoading]);

    const displayTrips = useMemo(() => {
        if (!rawTrips) return [];
        let filtered = rawTrips.filter(t => t.id !== '_init');

        if (searchQuery.trim()) {
            const s = searchQuery.toLowerCase();
            filtered = filtered.filter(t => 
                t.origin.toLowerCase().includes(s) || 
                t.destination.toLowerCase().includes(s) || 
                t.busNumber?.toLowerCase().includes(s)
            );
        }

        const hubPrefix = selectedHub.split(' ')[0].toLowerCase();
        return filtered.sort((a, b) => {
            const aMatch = a.origin.toLowerCase().includes(hubPrefix);
            const bMatch = b.origin.toLowerCase().includes(hubPrefix);
            if (aMatch && !bMatch) return -1;
            if (!aMatch && bMatch) return 1;
            return 0;
        });
    }, [rawTrips, searchQuery, selectedHub]);

    if (isUserLoading || isTripsLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-screen flex-col bg-background font-display max-w-md mx-auto w-full border-x shadow-2xl animate-in fade-in duration-700 pb-32">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border/50 px-6 pt-12 pb-4">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                        <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={() => router.push('/dashboard')}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <h1 className="text-sm font-black uppercase tracking-[0.2em]">Inter-City Hub</h1>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <div className="group flex cursor-pointer items-center gap-1.5 mt-0.5">
                                        <span className={cn("size-1.5 rounded-full", isDetecting ? "bg-amber-500 animate-pulse" : "bg-primary")}></span>
                                        <span className="text-[10px] font-black text-primary uppercase tracking-widest truncate max-w-[150px]">
                                            {selectedHub}
                                        </span>
                                        <ChevronDown className="size-3 text-muted-foreground group-hover:text-primary" />
                                    </div>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start" className="w-56 rounded-2xl p-2 shadow-2xl">
                                    <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest px-3 py-2 text-muted-foreground">Select Terminal Hub</DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    {MAJOR_HUBS.map(hub => (
                                        <DropdownMenuItem key={hub} onSelect={() => setSelectedHub(hub)} className="rounded-xl py-2.5 px-3 font-bold text-xs uppercase cursor-pointer">
                                            {hub}
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" asChild>
                        <Link href="/profile/history"><History size={20} /></Link>
                    </Button>
                </div>

                <div className="relative group">
                    <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" size={18} />
                    <Input 
                        className="h-14 pl-12 pr-12 rounded-2xl bg-secondary/50 border-none shadow-inner font-black uppercase tracking-widest text-[10px]" 
                        placeholder="Search Corridors or Bus IDs..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                        <button onClick={() => setSearchQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                            <X size={16}/>
                        </button>
                    )}
                </div>
            </header>

            <main className="flex-1 p-6 space-y-6 overflow-y-auto no-scrollbar">
                <Link href="/profile/wallet" className="block p-6 rounded-[2rem] bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-xl shadow-amber-500/20 relative overflow-hidden group active:scale-[0.98] transition-all">
                    <div className="absolute -right-4 -top-4 opacity-20 group-hover:scale-110 transition-transform duration-700">
                        <Sparkles size={100} />
                    </div>
                    <div className="relative z-10 flex flex-col gap-1">
                        <p className="text-[9px] font-black uppercase tracking-[0.3em] opacity-80">Loyalty Integration</p>
                        <h3 className="text-xl font-black uppercase tracking-tighter">Apply Rewards</h3>
                        <p className="text-[10px] font-medium opacity-70 mt-2">Convert Star Points to Travel Balance</p>
                    </div>
                    <div className="absolute right-6 bottom-6 size-10 rounded-xl bg-white/20 flex items-center justify-center border border-white/10 group-hover:translate-x-1 transition-transform">
                        <ArrowRight size={20} />
                    </div>
                </Link>

                <div className="flex items-center justify-between px-1">
                    <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em]">
                        {searchQuery ? 'Search Results' : `Missions from ${selectedHub.split(' ')[0]}`}
                    </h3>
                    <Badge variant="outline" className="text-[8px] font-black uppercase border-primary/20 text-primary">Live Manifest</Badge>
                </div>

                <div className="flex flex-col gap-4">
                    {displayTrips.length > 0 ? displayTrips.map(trip => (
                        <TripCard key={trip.id} trip={trip} />
                    )) : (
                        <div className="py-24 text-center flex flex-col items-center gap-6 opacity-30 grayscale">
                            <Bus size={64} className="text-muted-foreground" />
                            <div className="space-y-2 px-8">
                                <h3 className="text-xl font-black uppercase tracking-tighter">No Hubs Active</h3>
                                <p className="text-xs font-bold uppercase tracking-widest leading-relaxed text-center">No missions currently synchronized from this terminal node.</p>
                            </div>
                        </div>
                    )}
                </div>
            </main>
            <BottomNav />
        </div>
    );
}

function TripCard({ trip }: { trip: Trip }) {
    const dateVal = trip.departureAt?.toDate ? trip.departureAt.toDate() : (trip.departureAt?.seconds ? new Date(trip.departureAt.seconds * 1000) : new Date(trip.departureAt));
    const percent = (trip.occupancy / (trip.totalSeats || 75)) * 100;
    const isHigh = percent > 80;

    return (
        <Link href={`/bus/${trip.id}/book`} className="group relative block bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 rounded-[2.5rem] p-6 shadow-sm hover:shadow-xl active:scale-[0.98] overflow-hidden">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-6">
                <div className="flex items-center gap-4 flex-1">
                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                        <Bus size={24} />
                    </div>
                    <div>
                        <div className="flex items-center gap-3">
                            <span className="text-lg font-black uppercase tracking-tighter">{trip.origin.split(' ')[0]}</span>
                            <ArrowRightLeft className="size-4 text-muted-foreground opacity-40 shrink-0" />
                            <span className="text-lg font-black uppercase tracking-tighter text-primary">{trip.destination.split(' ')[0]}</span>
                        </div>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">
                            Bus: <span className="font-mono text-foreground">#{trip.busNumber || 'TBD'}</span> • {format(dateVal, 'p')}
                        </p>
                    </div>
                </div>
                <div className="text-right">
                    <p className="text-xl font-black tracking-tighter text-foreground">₣{trip.price.toLocaleString()}</p>
                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">Per Seat</p>
                </div>
            </div>

            <div className="space-y-3">
                <div className="flex justify-between items-end px-1">
                    <div className="flex items-center gap-2">
                        <Users size={12} className="text-muted-foreground" />
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Load Factor ({percent.toFixed(0)}%)</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <AgencyBadge agencyId={trip.agencyId} />
                        <span className="text-xs font-black uppercase tracking-tighter">{(trip.totalSeats || 75) - trip.occupancy} <span className="text-[9px] font-medium text-muted-foreground opacity-60">Left</span></span>
                    </div>
                </div>
                <div className="w-full h-2.5 bg-secondary rounded-full overflow-hidden shadow-inner">
                    <div className={cn("h-full transition-all duration-1000", isHigh ? "bg-orange-500" : "bg-primary")} style={{ width: `${percent}%` }}></div>
                </div>
            </div>
            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </Link>
    );
}
