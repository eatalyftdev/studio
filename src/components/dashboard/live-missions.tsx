
'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { Bus, ArrowRight, ArrowRightLeft, Users } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import { useGeolocation } from '@/hooks/use-geolocation';

type Trip = {
    id: string;
    origin: string;
    destination: string;
    price: number;
    occupancy: number;
    totalSeats: number;
    status: string;
    departureAt: any;
    busClass?: string;
};

export function LiveMissions() {
    const firestore = useFirestore();
    const { location } = useGeolocation();

    const tripsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(
            collection(firestore, 'trips'),
            where('status', 'in', ['scheduled', 'boarding']),
            orderBy('departureAt', 'asc'),
            limit(10)
        );
    }, [firestore]);

    const { data: trips, isLoading } = useCollection<Trip>(tripsQuery);

    const prioritizedTrips = useMemo(() => {
        if (!trips) return [];
        const filtered = trips.filter(t => t.id !== '_init');
        
        // If we have a location, we could prioritize local hub departures
        if (location) {
            return [...filtered].sort((a, b) => {
                const aInHub = a.origin.toLowerCase().includes('douala') || a.origin.toLowerCase().includes('yaounde');
                const bInHub = b.origin.toLowerCase().includes('douala') || b.origin.toLowerCase().includes('yaounde');
                if (aInHub && !bInHub) return -1;
                if (!aInHub && bInHub) return 1;
                return 0;
            });
        }
        return filtered;
    }, [trips, location]);

    if (isLoading || prioritizedTrips.length === 0) return null;

    return (
        <section className="animate-in fade-in slide-in-from-bottom-2 duration-1000">
            <div className="flex items-center justify-between mb-6 px-1">
                <div className="flex flex-col">
                    <h3 className="text-foreground text-xl font-black uppercase tracking-tighter">Live Corridors</h3>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">National inter-city network</p>
                </div>
                <Link href="/bus" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-1.5 group">
                    Explore All <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
                </Link>
            </div>

            <Carousel opts={{ align: "start", dragFree: true }} className="w-full">
                <CarouselContent className="-ml-4">
                    {prioritizedTrips.map((trip) => {
                        const dateVal = trip.departureAt?.toDate ? trip.departureAt.toDate() : (trip.departureAt?.seconds ? new Date(trip.departureAt.seconds * 1000) : new Date());
                        const percent = (trip.occupancy / (trip.totalSeats || 1)) * 100;

                        return (
                            <CarouselItem key={trip.id} className="pl-4 basis-[85%]">
                                <Link href={`/bus/${trip.id}/book`} className="group block relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 rounded-[2rem] p-6 shadow-sm hover:shadow-xl overflow-hidden active:scale-[0.98]">
                                    <div className="flex justify-between items-start mb-6">
                                        <div className="flex items-center gap-4">
                                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                                                <Bus size={24} />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-3">
                                                    <span className="text-lg font-black uppercase tracking-tighter truncate">{trip.origin.split(' ')[0]}</span>
                                                    <ArrowRightLeft className="size-4 text-muted-foreground opacity-40 shrink-0" />
                                                    <span className="text-lg font-black uppercase tracking-tighter text-primary truncate">{trip.destination.split(' ')[0]}</span>
                                                </div>
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">
                                                    {format(dateVal, 'MMM dd • p')}
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-4 border-t border-border/10">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xl font-black tracking-tighter text-foreground">₣{trip.price.toLocaleString()}</span>
                                        </div>
                                        <div className="flex flex-col items-end">
                                            <div className="flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1">
                                                <Users size={10} /> {(trip.totalSeats || 75) - trip.occupancy} Left
                                            </div>
                                            <div className="w-20 h-1 bg-secondary rounded-full overflow-hidden">
                                                <div className={cn("h-full transition-all duration-1000", percent > 80 ? "bg-orange-500" : "bg-primary")} style={{ width: `${percent}%` }}></div>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                </Link>
                            </CarouselItem>
                        );
                    })}
                </CarouselContent>
            </Carousel>
        </section>
    );
}
