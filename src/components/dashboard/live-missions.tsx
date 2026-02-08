
'use client';

import React from 'react';
import Link from 'next/link';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { Bus, ArrowRight, ArrowRightLeft, Zap, Users } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from '@/components/ui/carousel';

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

    const tripsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(
            collection(firestore, 'trips'),
            where('status', 'in', ['scheduled', 'boarding']),
            orderBy('departureAt', 'asc'),
            limit(5)
        );
    }, [firestore]);

    const { data: trips, isLoading } = useCollection<Trip>(tripsQuery);

    const filteredTrips = trips?.filter(t => t.id !== '_init') || [];

    if (isLoading || filteredTrips.length === 0) return null;

    return (
        <section className="animate-in fade-in slide-in-from-bottom-2 duration-1000">
            <div className="flex items-center justify-between mb-6 px-1">
                <div className="flex flex-col">
                    <h3 className="text-foreground text-xl font-black uppercase tracking-tighter">Live Corridors</h3>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Inter-city mission network</p>
                </div>
                <Link href="/bus" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-1.5 group">
                    Discovery Hub <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
                </Link>
            </div>

            <Carousel opts={{ align: "start", dragFree: true }} className="w-full">
                <CarouselContent className="-ml-4">
                    {filteredTrips.map((trip) => {
                        const departureAt = trip.departureAt?.toDate ? trip.departureAt.toDate() : new Date();
                        const percent = (trip.occupancy / (trip.totalSeats || 1)) * 100;
                        const isHigh = percent > 80;

                        return (
                            <CarouselItem key={trip.id} className="pl-4 basis-[85%]">
                                <Link href={`/bus/${trip.id}/book`} className="group block relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 rounded-[2.5rem] p-6 shadow-sm hover:shadow-xl overflow-hidden active:scale-[0.98]">
                                    <div className="flex justify-between items-start mb-6">
                                        <div className="flex items-center gap-4">
                                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                                                <Bus size={24} />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-3">
                                                    <span className="text-lg font-black uppercase tracking-tighter">{trip.origin.split(' ')[0]}</span>
                                                    <ArrowRightLeft className="size-4 text-muted-foreground opacity-40 shrink-0" />
                                                    <span className="text-lg font-black uppercase tracking-tighter text-primary">{trip.destination.split(' ')[0]}</span>
                                                </div>
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">
                                                    {format(departureAt, 'MMM dd • p')}
                                                </p>
                                            </div>
                                        </div>
                                        {isHigh && (
                                            <Badge className="bg-orange-500 text-white font-black text-[8px] uppercase border-none animate-pulse">
                                                Last Call
                                            </Badge>
                                        )}
                                    </div>

                                    <div className="flex items-center justify-between pt-4 border-t border-border/10">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xl font-black tracking-tighter">₣{trip.price.toLocaleString()}</span>
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-40">Per Node</span>
                                        </div>
                                        <div className="flex flex-col items-end">
                                            <div className="flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1">
                                                <Users size={10} /> {trip.totalSeats - trip.occupancy} Left
                                            </div>
                                            <div className="w-20 h-1 bg-secondary rounded-full overflow-hidden">
                                                <div className={cn("h-full transition-all duration-1000", isHigh ? "bg-orange-500" : "bg-primary")} style={{ width: `${percent}%` }}></div>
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
