import Image from "next/image";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PlaceHolderImages } from "@/lib/placeholder-images";

const offers = [
  {
    id: "offer-1",
    title: "50% Off Your First 3 Food Orders",
    description: "Use code: NEW50",
  },
  {
    id: "offer-2",
    title: "Flat 25% Off on All Rides",
    description: "Limited time offer. No code required.",
  },
  {
    id: "offer-3",
    title: "Free Parcel Delivery This Weekend",
    description: "Send a package to your loved ones.",
  },
];

export default function OffersSection() {
  return (
    <section id="offers" className="py-16 lg:py-24 bg-secondary">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold font-headline text-foreground">
            Exclusive Offers & Discounts
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-body max-w-2xl mx-auto">
            Save big on your favorite services with our special deals.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {offers.map((offer) => {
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
