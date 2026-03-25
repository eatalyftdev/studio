
'use client';

/**
 * @fileOverview Featured City Nodes Section.
 * Visualizes the top travel corridors available within the ecosystem.
 * Synchronized with the live Destinations Registry in Firestore.
 */

import React from "react";
import Image from "next/image";
import { MapPin, ArrowRight, Plane, Globe } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { Button } from "@/components/ui/button";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection, query, orderBy, limit } from "firebase/firestore";
import Link from "next/link";

type Destination = {
  id: string;
  name: string;
  country: string;
  imageUrl: string;
  order: number;
};

export default function DestinationsSection() {
  const firestore = useFirestore();

  const destinationsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
        collection(firestore, 'destinations'), 
        orderBy('order', 'asc'),
        limit(10)
    );
  }, [firestore]);

  const { data: destinations, isLoading } = useCollection<Destination>(destinationsQuery);

  const filteredDests = destinations?.filter(d => d.id !== '_init') || [];

  if (!isLoading && filteredDests.length === 0) return null;

  return (
    <section id="destinations" className="py-24 bg-background overflow-hidden">
      <div className="container mx-auto px-4 md:px-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-12">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest">
                <Globe size={12} /> Global Discovery
            </div>
            <h2 className="text-4xl md:text-5xl font-black font-headline text-foreground uppercase tracking-tight leading-none">
              Explore Our <br/> <span className="text-primary">Ecosystem Hubs</span>
            </h2>
            <p className="text-lg text-muted-foreground font-medium max-w-md">
              Synchronized travel manifests for regional and international corridors.
            </p>
          </div>
          <Button variant="outline" className="rounded-xl font-black uppercase tracking-widest text-[10px] h-12 px-8 border-border hover:bg-secondary group" asChild>
            <Link href="/travel">
                Search Missions
                <ArrowRight className="ml-2 size-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </Button>
        </div>

        <Carousel opts={{ align: "start", loop: true }} className="w-full relative group/carousel">
          <CarouselContent className="-ml-4">
             {isLoading ? Array.from({length: 4}).map((_, i) => (
                <CarouselItem key={i} className="pl-4 basis-full sm:basis-1/2 lg:basis-1/4">
                    <Card className="h-[450px] animate-pulse bg-secondary/50 rounded-[3rem] border-none shadow-sm"/>
                </CarouselItem>
             )) : filteredDests.map((dest) => {
                // Ensure imageUrl is valid or provide a high-fidelity fallback
                const isValidImage = dest.imageUrl && dest.imageUrl.startsWith('http') && !dest.imageUrl.includes('.s3.amazonaws.com/');
                const finalImageUrl = isValidImage ? dest.imageUrl : `https://picsum.photos/seed/${dest.id}/600/800`;

                return (
                    <CarouselItem key={dest.id} className="pl-4 basis-full sm:basis-1/2 lg:basis-1/4">
                    <Link href="/travel" className="block h-full group/card">
                        <div className="relative h-[450px] w-full overflow-hidden rounded-[3rem] shadow-sm hover:shadow-2xl transition-all duration-1000 active:scale-[0.98]">
                            <Image
                            src={finalImageUrl}
                            alt={dest.name}
                            fill
                            className="object-cover transition-transform [transition-duration:3000ms] group-hover/card:scale-110"
                            unoptimized={!isValidImage} // Don't optimize if we're not sure about the host
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
                            
                            <div className="absolute bottom-10 left-8 right-8 space-y-2">
                                <div className="flex items-center gap-2 text-white/60 mb-2">
                                    <MapPin size={14} className="text-primary" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">{dest.country || 'HUB NODE'}</span>
                                </div>
                                <h3 className="text-4xl font-black text-white uppercase tracking-tighter leading-none group-hover/card:text-primary transition-colors">
                                    {dest.name}
                                </h3>
                                <div className="pt-6 border-t border-white/10 flex items-center justify-between opacity-0 group-hover/card:opacity-100 transition-opacity duration-700">
                                    <span className="text-[9px] font-black text-white uppercase tracking-widest">Activate Node</span>
                                    <div className="size-10 rounded-2xl bg-white text-primary flex items-center justify-center shadow-xl group-hover/card:translate-x-1 transition-transform">
                                        <ArrowRight size={20} strokeWidth={3} />
                                    </div>
                                </div>
                            </div>
                        </div>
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
