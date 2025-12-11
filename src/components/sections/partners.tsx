
import Image from "next/image";
import { Card, CardContent } from "@/components/ui/card";

const partners = [
    { name: "MTN Momo", logoUrl: "/logos/mtn.svg" },
    { name: "Orange", logoUrl: "/logos/orange.svg" },
    { name: "Mesomb", logoUrl: "/logos/mesomb.svg" },
    { name: "Flutterwave", logoUrl: "/logos/flutterwave.svg" },
    { name: "Visa", logoUrl: "/logos/visa.svg" },
    { name: "Mastercard", logoUrl: "/logos/mastercard.svg" },
    { name: "Google", logoUrl: "/logos/google.svg" },
    { name: "Meta", logoUrl: "/logos/meta.svg" },
];

export default function PartnersSection() {
  return (
    <section id="partners" className="py-16 lg:py-24 bg-background">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold font-headline text-foreground">
            Our Trusted Partners
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-body max-w-2xl mx-auto">
            We collaborate with industry leaders to bring you a seamless and integrated experience.
          </p>
        </div>
        <div className="relative">
            <div className="overflow-hidden w-full">
                <div className="flex animate-infinite-scroll group-hover:pause">
                    {partners.concat(partners).map((partner, index) => (
                         <div key={index} className="flex-shrink-0 w-48 h-24 flex items-center justify-center mx-4">
                            <Image
                                src={partner.logoUrl}
                                alt={`${partner.name} logo`}
                                width={120}
                                height={60}
                                className="object-contain max-h-12 w-auto grayscale opacity-60 hover:grayscale-0 hover:opacity-100 transition-all"
                            />
                        </div>
                    ))}
                </div>
            </div>
        </div>
      </div>
    </section>
  );
}
