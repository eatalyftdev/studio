'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy } from 'firebase/firestore';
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
    Bell
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import BottomNav from '@/components/bottom-nav';
import { useGeolocation } from '@/hooks/use-geolocation';
import { format } from 'date-fns';

type Trip = {
    id: string;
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

export default function BusDiscoveryPage() {
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { location } = useGeolocation();
    const [searchQuery, setSearchQuery] = useState('');
    const [userCity, setUserCity] = useState('Detecting Hub...');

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

    // Simple city detection from coordinates
    useEffect(() => {
        if (location && window.google) {
            const geocoder = new window.google.maps.Geocoder();
            geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
                if (status === 'OK' && results && results[0]) {
                    const city = results[0].address_components.find(c => c.types.includes('locality'));
                    setUserCity(city?.long_name || 'Major Hub');
                }
            });
        }
    }, [location]);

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

    const proximityTrips = useMemo(() => {
        // Prioritize trips from the user's city
        return [...filteredTrips].sort((a, b) => {
            const aMatch = a.origin.toLowerCase().includes(userCity.toLowerCase());
            const bMatch = b.origin.toLowerCase().includes(userCity.toLowerCase());
            if (aMatch && !bMatch) return -1;
            if (!aMatch && bMatch) return 1;
            return 0;
        });
    }, [filteredTrips, userCity]);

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
                            <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="size-1.5 rounded-full bg-green-500 animate-pulse"></span>
                                <span className="text-[9px] font-black text-primary uppercase tracking-widest">{userCity} Terminal</span>
                            </div>
                        </div>
                    </div>
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" asChild>
                        <Link href="/profile/history">
                            <History size={20} />
                        </Link>
                    </Button>
                </div>

                <div className="relative group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={18} />
                    <Input 
                        className="h-14 pl-12 pr-12 rounded-2xl bg-secondary/50 border-none shadow-inner font-bold uppercase tracking-widest text-[10px] focus-visible:ring-primary/20" 
                        placeholder="Search Destination Hub..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <div className="absolute right-4 top-1/2 -translate-y-1/2">
                        <SlidersHorizontal size={16} className="text-muted-foreground" />
                    </div>
                </div>
            </header>

            <main className="flex-1 p-6 space-y-10 overflow-y-auto no-scrollbar">
                
                {/* Featured Promo */}
                <section className="bg-primary rounded-[2rem] p-8 text-white relative overflow-hidden group shadow-2xl shadow-primary/20">
                    <div className="absolute top-0 right-0 p-8 opacity-10 rotate-12 transition-transform group-hover:scale-110">
                        <Sparkles size={160} />
                    </div>
                    <div className="relative z-10 space-y-4">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 border border-white/30 text-[9px] font-black uppercase tracking-widest">
                            Limited Protocol
                        </div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter leading-none">VIP <br/> UPGRADE</h2>
                        <p className="text-sm font-medium text-white/80 leading-relaxed max-w-[200px]">
                            Enjoy the executive lounge and extra legroom on all VIP Tier missions.
                        </p>
                        <Button variant="secondary" className="bg-white text-primary font-black uppercase tracking-widest text-[10px] h-10 px-6 rounded-xl shadow-lg">
                            Apply Rewards
                        </Button>
                    </div>
                </section>

                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em]">Departing Soon</h3>
                        <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary animate-pulse">Live Sync</Badge>
                    </div>

                    <div className="flex flex-col gap-4">
                        {proximityTrips.length > 0 ? proximityTrips.map(trip => {
                            const dateVal = trip.departureAt?.toDate ? trip.departureAt.toDate() : new Date();
                            const isVip = trip.busClass === 'vip';
                            const occupancyPercent = (trip.occupancy / trip.totalSeats) * 100;

                            return (
                                <Link key={trip.id} href={`/bus/${trip.id}/book`} className="group relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 rounded-[2rem] p-6 shadow-sm hover:shadow-xl active:scale-[0.98] overflow-hidden">
                                    <div className="flex justify-between items-start mb-6">
                                        <div className="flex items-center gap-4">
                                            <div className={cn(
                                                "size-12 rounded-2xl flex items-center justify-center transition-all duration-500 shadow-sm",
                                                isVip ? "bg-amber-500/10 text-amber-600" : "bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white"
                                            )}>
                                                <Bus size={24} />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-lg font-black uppercase tracking-tighter">{trip.origin.split(' ')[0]}</span>
                                                    <ArrowRightLeft className="size-3 text-muted-foreground opacity-40" />
                                                    <span className="text-lg font-black uppercase tracking-tighter text-primary">{trip.destination.split(' ')[0]}</span>
                                                </div>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{format(dateVal, 'MMM dd')} • {format(dateVal, 'p')}</span>
                                                    {isVip && <Badge className="h-4 px-1.5 bg-amber-500 text-white border-none text-[8px] font-black uppercase">VIP Tier</Badge>}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xl font-black tracking-tighter">₣{trip.price.toLocaleString()}</p>
                                            <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-1">Per Seat</p>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-4 border-t border-border/10">
                                        <div className="flex items-center gap-4">
                                            <div className="flex items-center gap-1.5 text-[10px] font-black text-muted-foreground uppercase tracking-tighter">
                                                <Clock size={12} className="text-primary" />
                                                Boarding
                                            </div>
                                            <div className="flex items-center gap-1.5 text-[10px] font-black text-muted-foreground uppercase tracking-tighter">
                                                <Shield size={12} className="text-primary" />
                                                Insured
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[9px] font-black text-muted-foreground uppercase opacity-40">Assets: #{trip.busNumber || 'TBD'}</span>
                                            <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                                        </div>
                                    </div>
                                    
                                    <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                </Link>
                            )
                        }) : (
                            <div className="py-24 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                                <Bus size={64} className="text-muted-foreground" />
                                <div className="space-y-2">
                                    <h3 className="text-xl font-black uppercase tracking-tighter">No Scheduled Hubs</h3>
                                    <p className="text-xs font-bold uppercase tracking-widest max-w-xs mx-auto">Wait for new mission node assignments.</p>
                                </div>
                            </div>
                        )}
                    </div>
                </section>
            </main>

            <BottomNav />
        </div>
    );
}
