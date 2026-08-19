'use client';

import React, { useMemo, useState, useEffect } from 'react';
import Image from 'next/image';
import { Bus, ArrowRight, ArrowRightLeft, Users, Clock, ShieldCheck, Sparkles, Building2, MapPin, UserCheck } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import AnimatedTextRoller from '@/components/shadcn-space/animated-text/animated-text-04';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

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
    busClass?: string;
    agencyId: string;
    stationName?: string;
    stationId?: string;
    subAgentName?: string;
};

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

export default function TripsSection() {
    const firestore = useFirestore();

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

    const filteredTrips = trips?.filter(t => t.id !== '_init') || [];

    if (!isLoading && filteredTrips.length === 0) return null;

    return (
        <section id="trips" className="py-24 bg-secondary/30 overflow-hidden">
            <div className="container mx-auto px-4 md:px-6">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-12">
                    <div className="space-y-4">
                        <AnimatedTextRoller prefix="EataLyft" className="text-sm sm:text-base" />
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest">
                            <Bus size={12} /> Travey Network
                        </div>
                        <h2 className="text-4xl md:text-5xl font-black font-headline text-foreground uppercase tracking-tight leading-none">
                            Live <span className="text-primary">Corridors</span>
                        </h2>
                        <p className="text-lg text-muted-foreground font-medium max-w-md">
                            Real-time inter-city departures synchronized with our national transport node.
                        </p>
                    </div>
                    <Button variant="outline" className="rounded-xl font-black uppercase tracking-widest text-[10px] h-12 px-8 border-border hover:bg-secondary group" asChild>
                        <Link href="/bus">
                            Search All Missions
                            <ArrowRight className="ml-2 size-4 group-hover:translate-x-1 transition-transform" />
                        </Link>
                    </Button>
                </div>

                <Carousel opts={{ align: "start", loop: true }} className="w-full relative group/carousel">
                    <CarouselContent className="-ml-4">
                        {isLoading ? Array.from({length: 3}).map((_, i) => (
                            <CarouselItem key={i} className="pl-4 md:basis-1/2 lg:basis-1/3">
                                <Card className="h-64 animate-pulse bg-secondary/50 rounded-[2.5rem] border-none"/>
                            </CarouselItem>
                        )) : filteredTrips.map((trip) => {
                            const percent = (trip.occupancy / (trip.totalSeats || 75)) * 100;
                            const isHigh = percent > 80;
                            const departureAt = trip.departureAt?.toDate ? trip.departureAt.toDate() : new Date();

                            return (
                                <CarouselItem key={trip.id} className="pl-4 md:basis-1/2 lg:basis-1/3">
                                    <Link href={`/bus/${trip.id}/book`} className="block h-full group/card">
                                        <Card className="h-full bg-card border-border/50 hover:border-primary/30 rounded-[2.5rem] transition-all duration-700 shadow-sm hover:shadow-2xl overflow-hidden active:scale-[0.98]">
                                            <CardContent className="p-8 space-y-8 relative">
                                                <div className="flex justify-between items-start">
                                                    <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover/card:bg-primary group-hover/card:text-white transition-all duration-500 shadow-sm">
                                                        <Bus size={28} />
                                                    </div>
                                                    <Badge variant="outline" className={cn(
                                                        "text-[9px] font-black uppercase tracking-widest px-3 py-1",
                                                        trip.busClass === 'vip' ? "bg-amber-500/10 text-amber-600 border-amber-500/20" : "bg-secondary text-muted-foreground"
                                                    )}>
                                                        {trip.busClass || 'Classic'} Node
                                                    </Badge>
                                                </div>

                                                <div className="space-y-4">
                                                    <div className="flex items-center gap-4">
                                                        <span className="text-2xl font-black uppercase tracking-tighter text-foreground leading-none">{trip.origin.split(' ')[0]}</span>
                                                        <ArrowRightLeft className="size-5 text-muted-foreground opacity-20 shrink-0" />
                                                        <span className="text-2xl font-black uppercase tracking-tighter text-primary leading-none">{trip.destination.split(' ')[0]}</span>
                                                    </div>
                                                    <div className="flex items-center gap-3 flex-wrap">
                                                        <div className="flex items-center gap-1.5 text-muted-foreground font-black text-[10px] uppercase tracking-widest">
                                                            <Clock size={12} className="text-primary" />
                                                            {format(departureAt, 'p')}
                                                        </div>
                                                        <span className="text-border text-xs">•</span>
                                                        <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                                                            Bus #{trip.busNumber || 'TBD'}
                                                        </div>
                                                        {(trip.stationName || trip.subAgentName) && (
                                                            <>
                                                                <span className="text-border text-xs">•</span>
                                                                <div className="flex items-center gap-1 text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                                                                    <MapPin size={9} className="text-primary opacity-70" />
                                                                    {trip.stationName || trip.subAgentName}
                                                                </div>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="pt-6 border-t border-border/10">
                                                    <div className="flex justify-between items-end mb-3 px-1">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <AgencyBadge agencyId={trip.agencyId} />
                                                            {trip.busClass && (
                                                                <span className={cn(
                                                                    "text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-lg border",
                                                                    trip.busClass === 'vip' ? "bg-amber-500/10 text-amber-600 border-amber-500/20" : "bg-secondary text-muted-foreground border-border/30"
                                                                )}>
                                                                    {trip.busClass}
                                                                </span>
                                                            )}
                                                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">LF: {percent.toFixed(0)}%</span>
                                                        </div>
                                                        <span className="text-xl font-black tracking-tighter text-foreground">₣{trip.price.toLocaleString()}</span>
                                                    </div>
                                                    <div className="w-full h-2 bg-secondary rounded-full overflow-hidden shadow-inner">
                                                        <div 
                                                            className={cn("h-full transition-all duration-1000", isHigh ? "bg-orange-500" : "bg-primary")} 
                                                            style={{ width: `${percent}%` }}
                                                        ></div>
                                                    </div>
                                                </div>
                                                
                                                <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover/card:opacity-100 transition-opacity"></div>
                                            </CardContent>
                                        </Card>
                                    </Link>
                                </CarouselItem>
                            );
                        })}
                    </CarouselContent>
                    
                    <div className="absolute top-1/2 -left-4 -right-4 flex justify-between pointer-events-none opacity-0 group-hover/carousel:opacity-100 transition-opacity duration-700">
                        <CarouselPrevious className="pointer-events-auto h-12 w-12 bg-white/90 dark:bg-black/60 backdrop-blur-md shadow-xl border-none left-0" />
                        <CarouselNext className="pointer-events-auto h-12 w-12 bg-white/90 dark:bg-black/60 backdrop-blur-md shadow-xl border-none right-0" />
                    </div>
                </Carousel>
            </div>
        </section>
    );
}
