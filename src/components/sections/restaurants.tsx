
'use client';

import React from "react";
import Image from "next/image";
import { Star, MapPin, ArrowRight, Utensils, Clock, Bike } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import { useCollection, useDoc, useFirestore, useMemoFirebase } from "@/firebase";
import { collection, query, doc } from "firebase/firestore";
import { useGeolocation } from "@/hooks/use-geolocation";
import { haversineDistance } from "@/lib/utils";
import Link from "next/link";

type Restaurant = {
  id: string;
  name: string;
  rating: number;
  discount?: string;
  address: string;
  slogan?: string;
  estimatedPrepTime?: number;
  location?: {
    latitude: number;
    longitude: number;
  };
  photoUrl?: string;
  status?: string;
};

export default function RestaurantsSection() {
    const { location: userLocation } = useGeolocation();
    const firestore = useFirestore();

    const vendorsQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return query(collection(firestore, 'vendors'));
    }, [firestore]);

    const parcelConfigRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/parcels', 'config');
    }, [firestore]);

    const { data: vendors, isLoading } = useCollection<Restaurant>(vendorsQuery);
    const { data: parcelConfig } = useDoc<any>(parcelConfigRef);

    const deliveryFee: number | null = React.useMemo(() => {
      if (!parcelConfig?.weightTiers?.length) return null;
      return parcelConfig.weightTiers[0].baseFare;
    }, [parcelConfig]);

    const deliveryRadiusKm: number = React.useMemo(() => {
      return parcelConfig?.foodDeliveryRadiusKm ?? 20;
    }, [parcelConfig]);

    const displayRestaurants = React.useMemo(() => {
        if (!vendors) return [];
        const valid = vendors.filter(r => r.id !== '_init');
        
        if (userLocation) {
            const nearby = valid
              .map(r => {
                if (!r.location?.latitude || !r.location?.longitude) return null;
                const dist = haversineDistance(userLocation, r.location);
                return dist <= deliveryRadiusKm ? { ...r, _dist: dist } : null;
              })
              .filter(Boolean) as (Restaurant & { _dist: number })[];
            // Sort by distance; fallback to all if nothing nearby
            if (nearby.length > 0) return nearby.sort((a, b) => a._dist - b._dist);
        }
        
        return valid;
    }, [vendors, userLocation, deliveryRadiusKm]);

  return (
    <section id="restaurants" className="py-24 bg-background overflow-hidden">
      <div className="container mx-auto px-4 md:px-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-12">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest">
                <Utensils size={12} /> Culinary Network
            </div>
            <h2 className="text-4xl md:text-5xl font-black font-headline text-foreground uppercase tracking-tight leading-none">
              Top Rated <br/> <span className="text-primary">Eatz Hubs</span>
            </h2>
            <p className="text-lg text-muted-foreground font-medium max-w-md">
              Discover elite culinary excellence synchronized across the Eatalyft node cluster.
            </p>
          </div>
          <Button variant="outline" className="rounded-xl font-black uppercase tracking-widest text-[10px] h-12 px-8 border-border hover:bg-secondary group" asChild>
            <Link href="/food">
                View Global Roster
                <ArrowRight className="ml-2 size-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </Button>
        </div>

        <Carousel opts={{ align: "start", loop: true }} className="w-full relative group/carousel">
          <CarouselContent className="-ml-4">
             {isLoading ? Array.from({length: 3}).map((_, i) => (
                <CarouselItem key={i} className="pl-4 md:basis-1/2 lg:basis-1/3">
                    <Card className="h-96 animate-pulse bg-secondary/50 rounded-[2.5rem] border-none"/>
                </CarouselItem>
             )) : displayRestaurants.map((restaurant) => {
              const image = restaurant.photoUrl || PlaceHolderImages.find((img) => img.id === 'restaurant-1')!.imageUrl;
              return (
                <CarouselItem key={restaurant.id} className="pl-4 md:basis-1/2 lg:basis-1/3">
                  <Link href={`/food/${restaurant.id}`} className="block h-full">
                    <Card className="h-full overflow-hidden group/card bg-card border-border/50 hover:border-primary/30 rounded-[2.5rem] transition-all duration-700 shadow-sm hover:shadow-2xl active:scale-[0.98]">
                      <div className="p-3 pb-0">
                        <div className="relative h-64 w-full overflow-hidden rounded-[2rem]">
                          <Image
                            src={image}
                            alt={restaurant.name}
                            fill
                            className="object-cover transition-transform duration-700 group/card:scale-110"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                          
                          <div className="absolute top-4 left-4 flex items-center gap-1.5 bg-black/60 backdrop-blur-md border border-white/10 px-2.5 py-1 rounded-xl shadow-lg">
                            <Star className="size-3 text-yellow-400 fill-current" />
                            <span className="font-black text-white text-[10px] uppercase tracking-tighter">{restaurant.rating?.toFixed(1) || '4.8'}</span>
                          </div>

                           {restaurant.discount && (
                            <Badge variant="destructive" className="absolute top-4 right-4 text-[9px] font-black uppercase tracking-widest px-3 py-1 shadow-lg shadow-primary/20">
                              {restaurant.discount}
                            </Badge>
                          )}
                          
                          <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2">
                             <div className="flex items-center gap-1.5 text-white/90 text-[10px] font-black uppercase tracking-widest bg-primary/80 backdrop-blur-sm px-3 py-1 rounded-lg">
                                <Clock size={12} />
                                {restaurant.estimatedPrepTime || 25}–{(restaurant.estimatedPrepTime || 25) + 10} MIN
                             </div>
                             {deliveryFee != null && (
                               <div className="flex items-center gap-1.5 text-white/90 text-[10px] font-black uppercase tracking-widest bg-black/60 backdrop-blur-sm px-3 py-1 rounded-lg border border-white/10">
                                 <Bike size={12} />
                                 ₣ {deliveryFee.toLocaleString()}
                               </div>
                             )}
                          </div>
                        </div>
                      </div>
                      
                      <div className="p-6 pt-5">
                        <h3 className="text-2xl font-black font-headline uppercase tracking-tighter truncate group-hover/card:text-primary transition-colors">
                          {restaurant.name}
                        </h3>
                        <div className="flex items-center gap-2 mt-1.5">
                            <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest truncate">{restaurant.slogan || 'Culinary Partner'}</p>
                        </div>
                        
                        <div className="mt-6 pt-6 border-t border-border/50 flex items-center justify-between">
                            <div className="flex items-center gap-3 text-muted-foreground">
                                <div className="flex items-center gap-1.5">
                                  <div className={`w-2 h-2 rounded-full ${restaurant.status === 'open' ? 'bg-green-500' : restaurant.status === 'closed' ? 'bg-red-500' : 'bg-zinc-500'}`} />
                                  <span className="text-[10px] font-bold uppercase tracking-widest">
                                    {restaurant.status === 'open' ? 'Open' : restaurant.status === 'closed' ? 'Closed' : restaurant.address?.split(',')[0]}
                                  </span>
                                </div>
                            </div>
                            <Button size="icon" variant="secondary" className="size-10 rounded-xl group-hover/card:bg-primary group-hover/card:text-white transition-all">
                                <ArrowRight size={18} />
                            </Button>
                        </div>
                      </div>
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
        
        {!isLoading && displayRestaurants.length === 0 && (
          <div className="text-center py-20 bg-secondary/30 rounded-[3rem] border border-dashed border-border mt-8">
            <Utensils className="mx-auto size-16 text-muted-foreground opacity-20 mb-4" />
            <h3 className="text-xl font-black uppercase tracking-tighter">No Kitchens Active</h3>
            <p className="text-muted-foreground mt-2 font-medium">Initialize the database from the Admin Terminal to see sample partners.</p>
          </div>
        )}
      </div>
    </section>
  );
}
