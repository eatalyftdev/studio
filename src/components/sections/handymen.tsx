'use client';

import React from "react";
import Image from "next/image";
import { Star, MapPin, ArrowRight, Wrench, ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection, query, where, limit } from "firebase/firestore";
import { useGeolocation } from "@/hooks/use-geolocation";
import { haversineDistance } from "@/lib/utils";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

type Handyman = {
  id: string;
  firstName: string;
  lastName: string;
  specialty: string;
  rating: number;
  ratePerHour: number;
  address: string;
  profileImageUrl?: string;
  isVerified: boolean;
  location?: { latitude: number; longitude: number };
};

export default function HandymenSection() {
    const { location: userLocation } = useGeolocation();
    const firestore = useFirestore();

    const handymenQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return query(collection(firestore, 'handymen'), limit(10));
    }, [firestore]);

    const { data: handymen, isLoading } = useCollection<Handyman>(handymenQuery);

    const displayHandymen = React.useMemo(() => {
        if (!handymen) return [];
        const valid = handymen.filter(h => h.id !== '_init');
        
        if (userLocation) {
            const nearby = valid.filter(pro => {
                if (!pro.location?.latitude || !pro.location?.longitude) return false;
                const distance = haversineDistance(userLocation, pro.location);
                return distance <= 20; 
            });
            return nearby.length > 0 ? nearby : valid;
        }
        return valid;
    }, [handymen, userLocation]);

  if (!isLoading && displayHandymen.length === 0) return null;

  return (
    <section id="handymen" className="py-24 bg-secondary/30 overflow-hidden">
      <div className="container mx-auto px-4 md:px-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-12">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest">
                <Wrench size={12} /> Technical Hub
            </div>
            <h2 className="text-4xl md:text-5xl font-black font-headline text-foreground uppercase tracking-tight leading-none">
              Verified <br/> <span className="text-primary">Technicians</span>
            </h2>
            <p className="text-lg text-muted-foreground font-medium max-w-md">
              Elite professionals synchronized with your local node for rapid assistance.
            </p>
          </div>
          <Button variant="outline" className="rounded-xl font-black uppercase tracking-widest text-[10px] h-12 px-8 border-border hover:bg-secondary group" asChild>
            <Link href="/handyman">
                Explore All Pros
                <ArrowRight className="ml-2 size-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </Button>
        </div>

        <Carousel opts={{ align: "start", loop: true }} className="w-full relative group/carousel">
          <CarouselContent className="-ml-4">
             {isLoading ? Array.from({length: 3}).map((_, i) => (
                <CarouselItem key={i} className="pl-4 md:basis-1/2 lg:basis-1/3">
                    <Card className="h-80 animate-pulse bg-secondary/50 rounded-[2.5rem] border-none"/>
                </CarouselItem>
             )) : displayHandymen.map((pro) => (
                <CarouselItem key={pro.id} className="pl-4 md:basis-1/2 lg:basis-1/3">
                  <Link href="/handyman" className="block h-full group/card">
                    <Card className="h-full bg-card border-border/50 hover:border-primary/30 rounded-[2.5rem] transition-all duration-700 shadow-sm hover:shadow-2xl active:scale-[0.98] overflow-hidden relative">
                      <CardContent className="p-8 space-y-6">
                        <div className="flex justify-between items-start">
                            <div className="relative">
                                <Avatar className="size-20 border-4 border-background shadow-xl rounded-[1.5rem]">
                                    <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                                    <AvatarFallback className="font-black bg-secondary text-primary text-xl uppercase">{pro.firstName[0]}</AvatarFallback>
                                </Avatar>
                                {pro.isVerified && (
                                    <div className="absolute -bottom-1 -right-1 bg-primary text-white rounded-full p-1.5 border-4 border-card z-20 shadow-lg">
                                        <ShieldCheck className="size-14" strokeWidth={3} />
                                    </div>
                                )}
                            </div>
                            <div className="text-right">
                                <p className="text-2xl font-black tracking-tighter text-foreground">₣{pro.ratePerHour.toLocaleString()}</p>
                                <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Per Hour</p>
                            </div>
                        </div>

                        <div className="space-y-1">
                            <h3 className="text-2xl font-black uppercase tracking-tighter text-foreground leading-none">{pro.firstName} {pro.lastName}</h3>
                            <Badge variant="secondary" className="text-[9px] font-black uppercase tracking-widest px-2 h-5 bg-secondary/50">{pro.specialty}</Badge>
                        </div>

                        <div className="pt-6 border-t border-border/10 flex items-center justify-between">
                            <div className="flex items-center gap-2 text-muted-foreground">
                                <MapPin size={14} className="text-primary" />
                                <span className="text-[10px] font-bold uppercase tracking-widest truncate max-w-[150px]">{pro.address?.split(',')[0] || 'Cameroon'}</span>
                            </div>
                            <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[10px] font-black border border-amber-500/20">
                                <Star className="size-3 fill-current" />
                                <span>{pro.rating?.toFixed(1) || '5.0'}</span>
                            </div>
                        </div>
                        <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover/card:opacity-100 transition-opacity"></div>
                      </CardContent>
                    </Card>
                  </Link>
                </CarouselItem>
              ))}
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
