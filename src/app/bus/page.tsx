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
    Users,
    Activity,
    ShieldCheck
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
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-secondary/50 border border-border/50 group-hover:bg-primary/10 group-hover:border-primary/20 transition-all duration-500">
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
        <div className="flex h-svh flex-col bg-background font-display max-w-md mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-700 overflow-hidden">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 pt-12 pb-4 shrink-0">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.push('/dashboard')}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div className="flex flex-col">
                            <h1 className="text-base font-black uppercase tracking-tighter">Inter-City Hub</h1>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <div className="group flex cursor-pointer items-center gap-1.5 mt-1">
                                        <span className={cn("size-1.5 rounded-full", isDetecting ? "bg-amber-500 animate-pulse" : "bg-primary shadow-[0_0_8px_rgba(242,13,13,0.4)]")}></span>
                                        <span className="text-[10px] font-black text-primary uppercase tracking-widest truncate max-w-[150px]">
                                            {selectedHub}
                                        </span>
                                        <ChevronDown className="size-3 text-muted-foreground group-hover:text-primary transition-transform" />
                                    </div>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start" className="w-64 rounded-[1.5rem] p-2 shadow-2xl border-border/50">
                                    <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest px-3 py-2 text-muted-foreground">Select Terminal Hub</DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    {MAJOR_HUBS.map(hub => (
                                        <DropdownMenuItem key={hub} onSelect={() => setSelectedHub(hub)} className="rounded-xl py-3 px-3 font-bold text-xs uppercase cursor-pointer hover:bg-primary/5 transition-all">
                                            {hub}
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 transition-all border border-border/50 shadow-sm" asChild>
                        <Link href="/profile/history"><History size={20} /></Link>
                    </Button>
                </div>

                <div className="relative group">
                    <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={18} />
                    <Input 
                        className="h-14 pl-14 pr-12 rounded-[1.5rem] bg-secondary/50 border-none shadow-inner font-black uppercase tracking-[0.2em] text-[10px] focus-visible:ring-1 focus-visible:ring-primary/20 transition-all" 
                        placeholder="SEARCH CORRIDORS..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                        <button onClick={() => setSearchQuery('')} className="absolute right-5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground active:scale-90 transition-all">
                            <X size={18}/>
                        </button>
                    )}
                </div>
            </header>

            <main className="flex-1 p-6 space-y-10 overflow-y-auto no-scrollbar pb-32">
                <Link href="/profile/wallet" className="block p-8 rounded-[2.5rem] bg-gradient-to-br from-[#1c2434] via-primary to-[#b80a0a] text-white shadow-2xl shadow-primary/20 relative overflow-hidden group active:scale-[0.98] transition-all duration-700">
                    <div className="absolute -right-10 -top-10 size-48 bg-white/10 rounded-full blur-[60px] group-hover:scale-110 transition-transform duration-1000"></div>
                    <div className="relative z-10 flex flex-col gap-10">
                        <div className="space-y-2">
                            <p className="text-[10px] font-black uppercase tracking-[0.4em] text-white/60">Loyalty Sync</p>
                            <h3 className="text-3xl font-black uppercase tracking-tighter leading-tight">Apply Reward <br/> Star Nodes</h3>
                        </div>
                        <div className="flex items-center justify-between border-t border-white/10 pt-6">
                            <p className="text-[10px] font-black uppercase tracking-widest opacity-80">Convert Points to Travel Balance</p>
                            <div className="size-10 rounded-xl bg-white/20 flex items-center justify-center border border-white/10 group-hover:translate-x-1 transition-transform">
                                <ArrowRight size={20} />
                            </div>
                        </div>
                    </div>
                </Link>

                <div className="flex items-center justify-between px-1">
                    <div className="flex flex-col gap-1">
                        <h3 className="text-2xl font-black uppercase tracking-tighter text-foreground leading-none">
                            {searchQuery ? 'Matched Hubs' : 'Active Corridors'}
                        </h3>
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified inter-city manifests</p>
                    </div>
                    <Badge variant="outline" className="text-[8px] font-black uppercase border-primary/20 text-primary bg-primary/5 px-2 h-5">Live Hubs</Badge>
                </div>

                <div className="flex flex-col gap-6">
                    {displayTrips.length > 0 ? displayTrips.map(trip => (
                        <TripCard key={trip.id} trip={trip} />
                    )) : (
                        <div className="py-24 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                            <Bus size={64} className="text-muted-foreground" />
                            <div className="space-y-2 px-8">
                                <h3 className="text-xl font-black uppercase tracking-tighter">No Hubs Active</h3>
                                <p className="text-[10px] font-bold uppercase tracking-widest leading-relaxed text-center opacity-60">No missions currently synchronized from this terminal node.</p>
                            </div>
                        </div>
                    )}
                </div>
            </main>
            
            <div className="absolute bottom-6 left-0 right-0 px-6 z-50 pointer-events-none md:hidden">
                <div className="bg-background/80 backdrop-blur-2xl border border-white/10 rounded-[2.5rem] shadow-2xl shadow-black/50 p-2.5 flex items-center justify-around h-20 w-full pointer-events-auto">
                    <Link href="/dashboard" className="flex-1 flex flex-col items-center justify-center gap-1.5 opacity-40">
                        <Activity size={20} />
                        <span className="text-[8px] font-black uppercase tracking-widest">Horizon</span>
                    </Link>
                    <div className="relative -top-10 group">
                        <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl"></div>
                        <div className="relative bg-primary text-white rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl shadow-primary/40 border-4 border-background">
                            <Bus size={28} className="animate-pulse" />
                        </div>
                    </div>
                    <Link href="/profile" className="flex-1 flex flex-col items-center justify-center gap-1.5 opacity-40">
                        <ShieldCheck size={20} />
                        <span className="text-[8px] font-black uppercase tracking-widest">Secure</span>
                    </Link>
                </div>
            </div>
        </div>
    );
}

function TripCard({ trip }: { trip: Trip }) {
    const dateVal = trip.departureAt?.toDate ? trip.departureAt.toDate() : (trip.departureAt?.seconds ? new Date(trip.departureAt.seconds * 1000) : new Date(trip.departureAt));
    const percent = (trip.occupancy / (trip.totalSeats || 75)) * 100;
    const isHigh = percent > 80;

    return (
        <Link href={`/bus/${trip.id}/book`} className="group relative block bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-sm hover:shadow-2xl active:scale-[0.98] overflow-hidden">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-8 mb-8">
                <div className="flex items-center gap-6 flex-1 min-w-0">
                    <div className="size-16 rounded-[1.5rem] bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-border/50">
                        <Bus size={32} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-4">
                            <span className="text-2xl font-black uppercase tracking-tighter text-foreground truncate">{trip.origin.split(' ')[0]}</span>
                            <ArrowRightLeft className="size-5 text-muted-foreground opacity-30 shrink-0" />
                            <span className="text-2xl font-black uppercase tracking-tighter text-primary truncate">{trip.destination.split(' ')[0]}</span>
                        </div>
                        <div className="flex items-center gap-3 mt-2">
                            <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest border-primary/20 text-primary bg-primary/5 px-2 h-5">#{trip.busNumber || 'TBD'}</Badge>
                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60 truncate">
                                {format(dateVal, 'p')} • {format(dateVal, 'MMM dd')}
                            </span>
                        </div>
                    </div>
                </div>
                <div className="text-right shrink-0">
                    <p className="text-2xl font-black tracking-tighter text-foreground leading-none">₣{trip.price.toLocaleString()}</p>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mt-1.5 opacity-60">Settlement</p>
                </div>
            </div>

            <div className="space-y-4">
                <div className="flex justify-between items-end px-1">
                    <div className="flex items-center gap-2">
                        <Users size={14} className="text-muted-foreground opacity-40" />
                        <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Load Factor ({percent.toFixed(0)}%)</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <AgencyBadge agencyId={trip.agencyId} />
                        <span className="text-xs font-black uppercase tracking-tighter text-foreground">{(trip.totalSeats || 75) - trip.occupancy} <span className="text-[9px] opacity-40 uppercase">Left</span></span>
                    </div>
                </div>
                <div className="w-full h-2.5 bg-secondary rounded-full overflow-hidden shadow-inner border border-border/20 p-0.5">
                    <div 
                        className={cn(
                            "h-full rounded-full transition-all duration-[2000ms] ease-out", 
                            isHigh ? "bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.4)]" : "bg-primary shadow-[0_0_10px_rgba(242,13,13,0.4)]"
                        )} 
                        style={{ width: `${percent}%` }}
                    ></div>
                </div>
            </div>
            <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
        </Link>
    );
}