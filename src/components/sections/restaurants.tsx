'use client';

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

type Restaurant = {
  id: string;
  name: string;
  rating: number;
  discount?: string;
  location: {
    latitude: number;
    longitude: number;
  };
};

const restaurantsData = [
  { id: "restaurant-1", name: "The Gourmet Spot", rating: 4.8, discount: "20% OFF", location: { latitude: 4.05, longitude: 9.71 } },
  { id: "restaurant-2", name: "Vegan's Delight", rating: 4.9, discount: "15% OFF", location: { latitude: 4.06, longitude: 9.72 } },
  { id: "restaurant-3", name: "Pizza Palace", rating: 4.6, discount: "Buy 1 Get 1", location: { latitude: 4.04, longitude: 9.70 } },
  { id: "restaurant-4", name: "Noodle House", rating: 4.7, discount: "Free Delivery", location: { latitude: 4.055, longitude: 9.715 } },
  { id: "restaurant-5", name: "Sushi Central", rating: 4.9, discount: "30% OFF", location: { latitude: 4.045, longitude: 9.705 } },
  { id: "restaurant-6", name: "Taco Fiesta", rating: 4.5, discount: "10% OFF", location: { latitude: 4.065, longitude: 9.725 } },
];


export default function RestaurantsSection() {
    const { location: userLocation, error: locationError } = useGeolocation();
    
    // In a real app, you would fetch this from Firestore and the location would not be hardcoded
    const restaurants = restaurantsData;
    const isLoading = false;

    const nearbyRestaurants = userLocation
    ? restaurants.filter(restaurant => {
        if (!restaurant.location?.latitude || !restaurant.location?.longitude) return false;
        const distance = haversineDistance(userLocation, restaurant.location);
        return distance <= 6; // 6km radius
      })
    : restaurants; // Show all if location is not available

  return (
    <section id="restaurants" className="py-16 lg:py-24 bg-background">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold font-headline text-foreground">
            Top Restaurants Near You
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-body max-w-2xl mx-auto">
            {userLocation ? "Discover culinary excellence from top-rated restaurants within a 6km radius." : "Allow location access to see restaurants near you."}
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
                  <div className="p-1">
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
                          <h3 className="text-xl font-bold font-headline">
                            {restaurant.name}
                          </h3>
                          <div className="flex items-center gap-2 mt-2">
                            <Star className="h-5 w-5 text-yellow-400 fill-yellow-400" />
                            <span className="font-semibold">{restaurant.rating}</span>
                            <span className="text-sm text-muted-foreground">(500+ ratings)</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </CarouselItem>
              );
            })}
          </CarouselContent>
          <CarouselPrevious className="ml-12" />
          <CarouselNext className="mr-12" />
        </Carousel>
      </div>
    </section>
  );
}
