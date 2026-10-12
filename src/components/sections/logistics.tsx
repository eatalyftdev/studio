import Image from "next/image";
import { Button } from "@/components/ui/button";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

export default function LogisticsSection() {
  const truckImg = PlaceHolderImages.find((img) => img.id === "logistics-truck");
  const carImg = PlaceHolderImages.find((img) => img.id === "logistics-car");
  const bikeImg = PlaceHolderImages.find((img) => img.id === "logistics-bike");

  return (
    <section id="logistics" className="py-16 lg:py-24 bg-background overflow-hidden">
      <div className="container mx-auto px-4 md:px-6">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          <div className="relative h-96 md:h-[500px]">
            {truckImg && (
              <Image
                src={truckImg.imageUrl}
                alt={truckImg.description}
                width={800}
                height={600}
                className="absolute top-0 left-0 w-4/5 rounded-2xl object-cover shadow-2xl z-10 transform -rotate-6 hover:rotate-0 hover:scale-105 transition-transform duration-500"
                data-ai-hint={truckImg.imageHint}
              />
            )}
            {carImg && (
              <Image
                src={carImg.imageUrl}
                alt={carImg.description}
                width={600}
                height={400}
                className="absolute bottom-0 right-0 w-3/5 rounded-2xl object-cover shadow-2xl z-20 transform rotate-3 hover:rotate-0 hover:scale-105 transition-transform duration-500"
                 data-ai-hint={carImg.imageHint}
              />
            )}
             {bikeImg && (
              <Image
                src={bikeImg.imageUrl}
                alt={bikeImg.description}
                width={400}
                height={400}
                className="absolute bottom-1/4 -left-12 w-48 h-48 rounded-full object-cover shadow-2xl z-30 border-4 border-background transform hover:scale-110 transition-transform duration-500"
                data-ai-hint={bikeImg.imageHint}
              />
            )}
          </div>
          <div className="text-center md:text-left">
            <h2 className="text-4xl font-bold font-headline text-foreground">
              Powerful Logistics, Simplified.
            </h2>
            <p className="text-2xl text-muted-foreground mt-2 font-body">
              From single parcels to full-scale supply chains.
            </p>
            <p className="mt-4 text-lg text-muted-foreground">
              Leverage our robust network for fast, reliable, and efficient deliveries. We handle the complexities so you can focus on what matters most.
            </p>
            <Button size="lg" className="mt-8 group" asChild>
                <Link href="/services/parcel-service">
                    Send a Parcel <ArrowRight className="ml-2 h-5 w-5 transition-transform group-hover:translate-x-1" />
                </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
