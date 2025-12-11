'use client';

import React from "react";
import Image from "next/image";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import { useGeolocation } from "@/hooks/use-geolocation";
import { haversineDistance } from "@/lib/utils";
import { useCollection, useFirestore, useMemoFirebase, useUser } from "@/firebase";
import { collection, query } from "firebase/firestore";

type Offer = {
  id: string;
  title: string;
  description: string;
  location?: {
    latitude: number;
    longitude: number;
  };
};

export default function OffersSection() {
  const { location: userLocation } = useGeolocation();
  const firestore = useFirestore();
  const { user } = useUser();

  const offersQuery = useMemoFirebase(() => {
      if (!firestore || !user) return null;
      return query(collection(firestore, 'offers'));
  }, [firestore, user]);

  const { data: offers, isLoading } = useCollection<Offer>(offersQuery);

  const nearbyOffers = React.useMemo(() => {
    if (!offers) return [];
    if (userLocation) {
        return offers.filter(offer => {
            if (!offer.location?.latitude || !offer.location?.longitude) return true; // Show offers without location
            const distance = haversineDistance(userLocation, offer.location);
            return distance <= 6; // 6km radius
        });
    }
    return offers; // Show all if location is not available
  }, [offers, userLocation]);

  return (
    <section id="offers" className="py-16 lg:py-24 bg-secondary">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold font-headline text-foreground">
            Exclusive Offers & Discounts
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-body max-w-2xl mx-auto">
            {userLocation ? "Save big on services near you with our special deals." : "Allow location access to see deals near you."}
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {isLoading && Array.from({length: 3}).map((_, i) => <Card key={i} className="h-96 animate-pulse bg-card" />)}
          {nearbyOffers.map((offer) => {
            const image = PlaceHolderImages.find((img) => img.id === offer.id);
            return (
              <Card key={offer.id} className="overflow-hidden group">
                 {image && (
                  <Image
                    src={image.imageUrl}
                    alt={offer.title}
                    width={800}
                    height={600}
                    className="object-cover w-full h-56 transition-transform duration-300 group-hover:scale-105"
                    data-ai-hint={image.imageHint}
                  />
                )}
                <CardHeader>
                  <CardTitle className="font-headline">{offer.title}</CardTitle>
                  <CardDescription>{offer.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button>Claim Offer</Button>
                </CardContent>
              </Card>
            );
          })}
          {!isLoading && nearbyOffers.length === 0 && (
            <p className="col-span-full text-center text-muted-foreground">No offers available at the moment.</p>
          )}
        </div>
      </div>
    </section>
  );
}
