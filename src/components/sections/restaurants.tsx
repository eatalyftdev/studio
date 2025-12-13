
'use client';

import React from "react";
import Image from "next/image";
import { Star } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { Badge } from "@/components/ui/badge";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection, query } from "firebase/firestore";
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
  location?: {
    latitude: number;
    longitude: number;
  };
};

export default function RestaurantsSection() {
    const { location: userLocation } = useGeolocation();
    const firestore = useFirestore();

    const restaurantsQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      // Fetching from 'vendors' collection as they represent restaurants
      return query(collection(firestore, 'vendors'));
    }, [firestore]);

    const { data: restaurants, isLoading } = useCollection<Restaurant>(restaurantsQuery);

    const nearbyRestaurants = React.useMemo(() => {
        if (!restaurants) return [];
        if (userLocation) {
            return restaurants.filter(restaurant => {
                if (!restaurant.location?.latitude || !restaurant.location?.longitude) return true; // Show vendors without location if user has location
                const distance = haversineDistance(userLocation, restaurant.location);
                return distance <= 15; // Increased radius to 15km
            });
        }
        return restaurants; // Show all if location is not available
    }, [restaurants, userLocation]);

  return (
    <section id="restaurants" className="py-16 lg:py-24 bg-background">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold font-headline text-foreground">
            Top Restaurants Near You
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-body max-w-2xl mx-auto">
            {userLocation ? "Discover culinary excellence from top-rated restaurants." : "Allow location access to see restaurants near you."}
          </p>
        </div>
        <Carousel
          opts={{
            align: "start",
            loop: true,
          }}
          className="w-full"
        >
          <CarouselContent>
             {isLoading && Array.from({length: 6}).map((_, i) => (
                <CarouselItem key={i} className="md:basis-1/2 lg:basis-1/3">
                    <div className="p-1">
                        <Card className="h-80 animate-pulse bg-muted"/>
                    </div>
                </CarouselItem>
             ))}
            {nearbyRestaurants.map((restaurant) => {
              const image = PlaceHolderImages.find((img) => img.id === restaurant.id);
              return (
                <CarouselItem key={restaurant.id} className="md:basis-1/2 lg:basis-1/3">
                  <Link href={`/food/${restaurant.id}`} className="p-1 block">
                    <Card className="overflow-hidden group">
                      <CardContent className="p-0">
                        <div className="relative">
                          {image && (
                            <Image
                              src={image.imageUrl}
                              alt={restaurant.name}
                              width={600}
                              height={400}
                              className="object-cover w-full h-56 transition-transform duration-300 group-hover:scale-105"
                              data-ai-hint={image.imageHint}
                            />
                          )}
                           {restaurant.discount && (
                            <Badge
                              variant="destructive"
                              className="absolute top-3 right-3 text-sm"
                            >
                              {restaurant.discount}
                            </Badge>
                          )}
                        </div>
                        <div className="p-4">
                          <h3 className="text-xl font-bold font-headline truncate">
                            {restaurant.name}
                          </h3>
                          <p className="text-sm text-muted-foreground truncate">{restaurant.slogan || restaurant.address}</p>
                          <div className="flex items-center gap-2 mt-2">
                            <Star className="h-5 w-5 text-yellow-400 fill-yellow-400" />
                            <span className="font-semibold">{restaurant.rating || 'N/A'}</span>
                            <span className="text-sm text-muted-foreground">(500+ ratings)</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </CarouselItem>
              );
            })}
             {!isLoading && nearbyRestaurants.length === 0 && (
              <CarouselItem className="w-full">
                <p className="text-center text-muted-foreground">No restaurants found nearby.</p>
              </CarouselItem>
            )}
          </CarouselContent>
          <CarouselPrevious className="ml-12" />
          <CarouselNext className="mr-12" />
        </Carousel>
      </div>
    </section>
  );
}
