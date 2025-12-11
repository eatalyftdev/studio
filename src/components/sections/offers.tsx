'use client';

import Image from "next/image";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import { useGeolocation } from "@/hooks/use-geolocation";
import { haversineDistance } from "@/lib/utils";


const offersData = [
  {
    id: "offer-1",
    title: "50% Off Your First 3 Food Orders",
    description: "Use code: NEW50",
    location: { latitude: 4.051, longitude: 9.712 }
  },
  {
    id: "offer-2",
    title: "Flat 25% Off on All Rides",
    description: "Limited time offer. No code required.",
    location: { latitude: 4.062, longitude: 9.723 }
  },
  {
    id: "offer-3",
    title: "Free Parcel Delivery This Weekend",
    description: "Send a package to your loved ones.",
     location: { latitude: 4.038, longitude: 9.699 }
  },
];

export default function OffersSection() {
  const { location: userLocation } = useGeolocation();

  // In a real app, you would fetch this from Firestore
  const offers = offersData;

  const nearbyOffers = userLocation
    ? offers.filter(offer => {
        if (!offer.location?.latitude || !offer.location?.longitude) return false;
        const distance = haversineDistance(userLocation, offer.location);
        return distance <= 6; // 6km radius
      })
    : offers; // Show all if location is not available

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
          {nearbyOffers.map((offer) => {
            const image = PlaceHolderImages.find((img) => img.id === offer.id);
            return (
              <Card key={offer.id} className="overflow-hidden group">
                 {image && (
                  <Image
                    src={image.imageUrl}
                    alt={image.description}
                    width={600}
                    height={400}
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
        </div>
      </div>
    </section>
  );
}
