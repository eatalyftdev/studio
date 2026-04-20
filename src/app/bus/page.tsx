'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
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
    ShieldCheck,
    Info,
    CheckCircle2
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import Link from 'next/link';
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Head from 'next/head';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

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
    stationId?: string;
    stationName?: string;
    stationLocation?: string;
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
    const [agency, setAgency] = useState<any>(null);

    useEffect(() => {
        if (!firestore || !agencyId) return;
        getDoc(doc(firestore, 'agencies', agencyId)).then(snap => {
            if (snap.exists()) setAgency(snap.data());
        }).catch(() => {});
    }, [firestore, agencyId]);

    if (!agency) return <div className="h-6 w-20 bg-secondary animate-pulse rounded-xl"></div>;

    return (
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-secondary/50 border border-border/50 group-hover:bg-primary/10 group-hover:border-primary/20 transition-all duration-500">
            <Avatar className="size-4 rounded-lg bg-white border border-border/20 shadow-sm">
                <AvatarImage src={agency.logoUrl} className="object-contain" />
                <AvatarFallback className="bg-transparent"><Building2 size={8} /></AvatarFallback>
            </Avatar>
            <span className="text-[9px] font-black text-foreground uppercase tracking-widest truncate max-w-[80px]">
                {agency.name}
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
    const [isInfoOpen, setIsInfoOpen] = useState(false);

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
                (t.origin || '').toLowerCase().includes(s) || 
                (t.destination || '').toLowerCase().includes(s) || 
                t.busNumber?.toLowerCase().includes(s)
            );
        }

        const hubPrefix = selectedHub.split(' ')[0].toLowerCase();
        return filtered.sort((a, b) => {
            const aMatch = (a.origin || '').toLowerCase().includes(hubPrefix);
            const bMatch = (b.origin || '').toLowerCase().includes(hubPrefix);
            if (aMatch && !bMatch) return -1;
            if (!aMatch && bMatch) return 1;
            return 0;
        });
    }, [rawTrips, searchQuery, selectedHub]);

    if (isUserLoading || isTripsLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-svh flex-col bg-background font-display w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-700 overflow-hidden">
            <Head>
                <title>Travey | Inter-City Bus Ticket Booking Cameroon</title>
                <meta name="description" content="Secure your inter-city travel manifests with Travey. Verified carrier partners and real-time seat selection across Cameroon." />
            </Head>
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 pt-12 pb-4 shrink-0">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="flex items-center justify-between w-full md:w-auto">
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
                        <div className="flex items-center gap-2">
                            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 border border-border/50" onClick={() => setIsInfoOpen(true)}>
                                <Info size={20} />
                            </Button>
                            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 transition-all border border-border/50 shadow-sm" asChild>
                                <Link href="/profile/history"><History size={20} /></Link>
                            </Button>
                        </div>
                    </div>

                    <div className="flex items-center gap-4 flex-1 max-w-2xl">
                        <div className="relative group flex-1">
                            <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={18} />
                            <Input 
                                className="h-14 pl-14 pr-12 rounded-[1.5rem] bg-secondary/50 border-none shadow-inner font-black uppercase tracking-[0.2em] text-[10px] focus-visible:ring-1 focus-visible:ring-primary/20 transition-all text-foreground" 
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
                    </div>
                </div>
            </header>

            <main className="flex-1 max-w-7xl mx-auto w-full p-6 md:p-10 space-y-10 overflow-y-auto no-scrollbar pb-32">
                <Link href="/profile/wallet" className="block p-10 rounded-[3rem] bg-gradient-to-br from-[#1c2434] via-primary to-[#b80a0a] text-white shadow-2xl shadow-primary/20 relative overflow-hidden group active:scale-[0.98] transition-all duration-700">
                    <div className="absolute -right-10 -top-10 size-64 bg-white/10 rounded-full blur-[80px] group-hover:scale-110 transition-transform duration-1000"></div>
                    <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-10">
                        <div className="space-y-3">
                            <p className="text-[10px] font-black uppercase tracking-[0.4em] text-white/60">Loyalty Sync</p>
                            <h3 className="text-3xl md:text-5xl font-black uppercase tracking-tighter leading-tight">Apply Reward <br/> Star Nodes</h3>
                            <p className="text-sm font-medium text-white/70 max-w-sm uppercase tracking-widest leading-relaxed">Convert your accrual points to instant travel balance for any mission.</p>
                        </div>
                        <div className="flex items-center gap-6">
                            <div className="hidden sm:flex flex-col items-end">
                                <span className="text-[9px] font-black text-white/40 uppercase tracking-widest">Protocol Sync</span>
                                <span className="text-xl font-black">AM-04-LIVE</span>
                            </div>
                            <div className="size-16 md:size-20 rounded-[1.5rem] md:rounded-[2rem] bg-white/20 flex items-center justify-center border border-white/10 group-hover:translate-x-2 transition-transform shadow-2xl backdrop-blur-md">
                                <ArrowRight size={32} strokeWidth={3} />
                            </div>
                        </div>
                    </div>
                </Link>

                <div className="flex items-center justify-between px-1">
                    <div className="flex flex-col gap-1">
                        <h3 className="text-2xl md:text-4xl font-black uppercase tracking-tighter text-foreground leading-none">
                            {searchQuery ? 'Matched Hubs' : 'Active Corridors'}
                        </h3>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified inter-city manifests</p>
                    </div>
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[9px] uppercase border-primary/20 text-primary bg-primary/5 tracking-widest">
                        <Activity size={14} className="mr-2 animate-pulse" />
                        Live Grid
                    </Badge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {displayTrips.length > 0 ? displayTrips.map(trip => (
                        <TripCard key={trip.id} trip={trip} />
                    )) : (
                        <div className="col-span-full py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                            <Bus size={64} className="text-muted-foreground" />
                            <div className="space-y-2 px-8">
                                <h3 className="text-xl font-black uppercase tracking-tighter">No Hubs Active</h3>
                                <p className="text-[10px] font-bold uppercase tracking-widest leading-relaxed text-center opacity-60">No missions currently synchronized from this terminal node.</p>
                            </div>
                        </div>
                    )}
                </div>
            </main>
            
            <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
                <DialogContent className="max-w-md rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                            <Bus className="text-primary size-6 animate-pulse" /> Travey Protocol
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Integrated Inter-City Network</DialogDescription>
                    </DialogHeader>
                    <div className="p-8 space-y-8">
                        <div className="space-y-6">
                            <div className="flex items-start gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Building2 size={20}/></div>
                                <div>
                                    <h4 className="font-black text-sm uppercase tracking-tighter">Verified Agencies</h4>
                                    <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">We partner with the leading bus agencies in Cameroon, ensuring all fleet assets meet administrative safety standards.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Activity size={20}/></div>
                                <div>
                                    <h4 className="font-black text-sm uppercase tracking-tighter">Real-time Manifests</h4>
                                    <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Secure your seat in real-time. Our grid synchronizes with station terminals to provide live occupancy data.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><CheckCircle2 size={20}/></div>
                                <div>
                                    <h4 className="font-black text-sm uppercase tracking-tighter">Digital Boarding</h4>
                                    <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Eliminate paper friction. Present your encrypted QR voucher at the terminal gate for instant authorization.</p>
                                </div>
                            </div>
                        </div>
                        <Button onClick={() => setIsInfoOpen(false)} className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px]">Acknowledge manifesto</Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function TripCard({ trip }: { trip: Trip }) {
    const dateVal = trip.departureAt?.toDate ? trip.departureAt.toDate() : (trip.departureAt?.seconds ? new Date(trip.departureAt.seconds * 1000) : new Date(trip.departureAt));
    const percent = (trip.occupancy / (trip.totalSeats || 75)) * 100;
    const isHigh = percent > 80;

    return (
        <Link href={`/bus/${trip.id}/book`} className="group relative block bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[3rem] p-8 shadow-sm hover:shadow-xl active:scale-[0.98] overflow-hidden text-foreground">
            <div className="flex flex-col justify-between h-full gap-8">
                <div className="flex justify-between items-start">
                    <div className="size-16 rounded-[1.5rem] bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-border/50">
                        <Bus size={32} />
                    </div>
                    <div className="text-right shrink-0">
                        <p className="text-3xl font-black tracking-tighter text-foreground leading-none">₣{trip.price.toLocaleString()}</p>
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mt-1.5 opacity-60">Manifest Fare</p>
                    </div>
                </div>

                <div className="min-w-0 flex-1 space-y-4">
                    <div className="flex items-center gap-4">
                        <span className="text-2xl font-black uppercase tracking-tighter text-foreground truncate">{trip.origin.split(' ')[0]}</span>
                        <ArrowRightLeft className="size-5 text-muted-foreground opacity-30 shrink-0" />
                        <span className="text-2xl font-black uppercase tracking-tighter text-primary truncate">{trip.destination.split(' ')[0]}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest border-primary/20 text-primary bg-primary/5 px-2 h-5">#{trip.busNumber || 'TBD'}</Badge>
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60 truncate">
                            {format(dateVal, 'p')} • {format(dateVal, 'MMM dd')}
                        </span>
                    </div>
                    {trip.stationName && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-primary/5 border border-primary/20 w-fit">
                            <MapPin size={9} className="text-primary shrink-0" />
                            <span className="text-[9px] font-black text-primary uppercase tracking-widest truncate max-w-[140px]">{trip.stationName}</span>
                        </div>
                    )}
                </div>

                <div className="space-y-4 pt-4 border-t border-border/10">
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
                    <div className="w-full h-3 bg-secondary rounded-full overflow-hidden shadow-inner border border-border/20 p-0.5">
                        <div 
                            className={cn(
                                "h-full rounded-full transition-all [transition-duration:2000ms] ease-out", 
                                isHigh ? "bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.4)]" : "bg-primary shadow-[0_0_10px_rgba(242,13,13,0.4)]"
                            )} 
                            style={{ width: `${percent}%` }}
                        ></div>
                    </div>
                </div>
            </div>
            <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
        </Link>
    );
}
