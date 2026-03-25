
'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { Bus, ArrowRight, ArrowRightLeft, Users, Clock } from 'lucide-react';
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
    busNumber?: string;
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
                    <h3 className="text-foreground text-2xl font-black uppercase tracking-tighter">Active Corridors</h3>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified inter-city departures</p>
                </div>
                <Link href="/bus" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-1.5 group">
                    Full Network <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
                </Link>
            </div>

            <Carousel opts={{ align: "start", dragFree: true }} className="w-full">
                <CarouselContent className="-ml-4">
                    {prioritizedTrips.map((trip) => {
                        const dateVal = trip.departureAt?.toDate ? trip.departureAt.toDate() : (trip.departureAt?.seconds ? new Date(trip.departureAt.seconds * 1000) : new Date());
                        const percent = (trip.occupancy / (trip.totalSeats || 1)) * 100;
                        const isFull = percent >= 95;

                        return (
                            <CarouselItem key={trip.id} className="pl-4 basis-[90%] md:basis-[45%] lg:basis-[48%]">
                                <Link href={`/bus/${trip.id}/book`} className="group block relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-sm hover:shadow-2xl overflow-hidden active:scale-[0.98]">
                                    <div className="flex justify-between items-start mb-10">
                                        <div className="flex items-center gap-5">
                                            <div className="size-16 rounded-3xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-700 shadow-sm">
                                                <Bus size={32} />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-4">
                                                    <span className="text-2xl font-black uppercase tracking-tighter truncate">{trip.origin.split(' ')[0]}</span>
                                                    <ArrowRightLeft className="size-5 text-muted-foreground opacity-20 shrink-0" />
                                                    <span className="text-2xl font-black uppercase tracking-tighter text-primary truncate">{trip.destination.split(' ')[0]}</span>
                                                </div>
                                                <div className="flex items-center gap-3 mt-2">
                                                    <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest border-primary/20 text-primary px-2 h-5 bg-primary/5">
                                                        #{trip.busNumber || 'TBD'}
                                                    </Badge>
                                                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                                                        {format(dateVal, 'MMM dd • p')}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right flex flex-col items-end">
                                            <p className="text-2xl font-black tracking-tighter text-foreground leading-none">₣{trip.price.toLocaleString()}</p>
                                            <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mt-1 opacity-60">Settlement</p>
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        <div className="flex justify-between items-end px-1">
                                            <div className="flex items-center gap-2">
                                                <Users size={14} className="text-muted-foreground" />
                                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Load Factor ({percent.toFixed(0)}%)</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                {isFull && <Badge className="bg-emerald-500 text-white font-black text-[8px] h-4 uppercase border-none px-1.5">FULL</Badge>}
                                                <span className="text-xs font-black uppercase tracking-tighter">{(trip.totalSeats || 75) - trip.occupancy} <span className="text-[9px] font-medium opacity-40">Left</span></span>
                                            </div>
                                        </div>
                                        <div className="w-full h-2.5 bg-secondary rounded-full overflow-hidden shadow-inner border border-border/20">
                                            <div 
                                                className={cn(
                                                    "h-full rounded-full transition-all [transition-duration:2000ms] ease-out",
                                                    isFull ? "bg-emerald-500" : "bg-primary shadow-[0_0_15px_rgba(242,13,13,0.4)]"
                                                )} 
                                                style={{ width: `${percent}%` }}
                                            ></div>
                                        </div>
                                    </div>
                                    <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                </Link>
                            </CarouselItem>
                        );
                    })}
                </CarouselContent>
            </Carousel>
        </section>
    );
}
