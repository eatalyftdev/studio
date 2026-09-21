
'use client';

import React from "react";
import Image from "next/image";
import { Star, MapPin, ArrowRight, BedDouble, ShieldCheck, Wifi, Waves, Car, Sparkles, Building } from "lucide-react";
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

type Hotel = {
  id: string;
  name: string;
  address: string;
  category: string;
  rating: number;
  isVerified: boolean;
  status: string;
  location?: { latitude: number; longitude: number };
  amenities?: string[];
  photoUrl?: string;
  pricePerNight?: number;
};

const amenityIcons: Record<string, any> = {
    wifi: Wifi,
    pool: Waves,
    parking: Car,
};

export default function HotelsSection() {
    const { location: userLocation } = useGeolocation();
    const firestore = useFirestore();

    const hotelsQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return query(
          collection(firestore, 'hotels'), 
          where('status', '==', 'active'),
          limit(10)
      );
    }, [firestore]);

    const { data: hotels, isLoading } = useCollection<Hotel>(hotelsQuery);

    const displayHotels = React.useMemo(() => {
        if (!hotels) return [];
        const valid = hotels.filter(h => h.id !== '_init');
        
        if (userLocation) {
            return valid.filter(hotel => {
                if (!hotel.location?.latitude || !hotel.location?.longitude) return true;
                const distance = haversineDistance(userLocation, hotel.location);
                return distance <= 200; // 200km search radius
            });
        }
        return valid;
    }, [hotels, userLocation]);

  if (!isLoading && displayHotels.length === 0) return null;

  return (
    <section id="hotels" className="py-24 bg-background overflow-hidden">
      <div className="container mx-auto px-4 md:px-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-12">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-[10px] font-black uppercase tracking-widest">
                <BedDouble size={12} /> Elite Stays
            </div>
            <h2 className="text-4xl md:text-5xl font-black font-headline text-foreground uppercase tracking-tight leading-none">
              Premium <br/> <span className="text-primary">Hospitality Hubs</span>
            </h2>
            <p className="text-lg text-muted-foreground font-medium max-w-md">
              Synchronized luxury stays within 200km of your current node.
            </p>
          </div>
          <Button variant="outline" className="rounded-xl font-black uppercase tracking-widest text-[10px] h-12 px-8 border-border hover:bg-secondary group" asChild>
            <Link href="/travel">
                Explore All Stays
                <ArrowRight className="ml-2 size-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </Button>
        </div>

        <Carousel opts={{ align: "start", loop: true }} className="w-full relative group/carousel">
          <CarouselContent className="-ml-4">
             {isLoading ? Array.from({length: 3}).map((_, i) => (
                <CarouselItem key={i} className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4">
                    <Card className="h-[400px] animate-pulse bg-secondary/50 rounded-[3rem] border-none shadow-sm"/>
                </CarouselItem>
             )) : displayHotels.map((hotel) => (
                <CarouselItem key={hotel.id} className="pl-4 md:basis-1/2 lg:basis-1/3 xl:basis-1/4">
                  <Link href={`/travel`} className="block h-full group/card">
                    <Card className="h-full bg-card border-border/50 hover:border-primary/30 rounded-[3rem] transition-all duration-1000 shadow-sm hover:shadow-2xl active:scale-[0.98] overflow-hidden relative">
                      <div className="relative aspect-[4/5] w-full overflow-hidden">
                        <Image
                          src={hotel.photoUrl || "/images/services/hotel-stay.jpg"}
                          alt={hotel.name}
                          fill
                          className="object-cover transition-transform [transition-duration:3000ms] group-hover/card:scale-110"
                          sizes="(max-width: 768px) 100vw, (max-width: 1280px) 33vw, 25vw"
                          unoptimized={Boolean(hotel.photoUrl)}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/20 to-transparent" />
                        
                        <div className="absolute top-6 left-6 flex items-center gap-2 bg-black/60 backdrop-blur-md px-4 py-1.5 rounded-2xl border border-white/10 shadow-2xl">
                            <Star className="size-3.5 text-yellow-400 fill-current" />
                            <span className="font-black text-white text-[11px] uppercase tracking-tighter">{hotel.rating?.toFixed(1) || '4.9'}</span>
                        </div>

                        <div className="absolute top-6 right-6">
                            <Badge className="bg-primary text-white border-none font-black text-[8px] uppercase tracking-widest px-3 h-6 shadow-xl">
                                {hotel.category || 'Hotel'}
                            </Badge>
                        </div>

                        <div className="absolute bottom-8 left-8 right-8 space-y-4">
                            <div className="space-y-1">
                                <h3 className="text-2xl font-black text-white uppercase tracking-tighter leading-none group-hover/card:text-primary transition-colors">{hotel.name}</h3>
                                <div className="flex items-center gap-2 text-white/60">
                                    <MapPin size={12} className="text-primary" />
                                    <span className="text-[10px] font-bold uppercase tracking-widest truncate">{hotel.address?.split(',')[0] || 'Cameroon Hub'}</span>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                {hotel.amenities?.slice(0, 3).map((amenity) => {
                                    const Icon = amenityIcons[amenity.toLowerCase()] || Sparkles;
                                    return (
                                        <div key={amenity} className="size-8 rounded-xl bg-white/10 backdrop-blur-md border border-white/10 flex items-center justify-center text-white">
                                            <Icon size={14} />
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                                <div className="flex flex-col">
                                    <span className="text-[8px] font-black text-white/40 uppercase tracking-widest">Starts From</span>
                                    <p className="text-xl font-black text-white tracking-tighter leading-none">₣{(hotel.pricePerNight || 45000).toLocaleString()}</p>
                                </div>
                                <div className="size-10 rounded-2xl bg-white text-primary flex items-center justify-center shadow-xl group-hover/card:translate-x-1 transition-transform">
                                    <ArrowRight size={20} strokeWidth={3} />
                                </div>
                            </div>
                        </div>
                      </div>
                      <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover/card:opacity-100 transition-opacity"></div>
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
