import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export default function PartnerWithUsSection() {
    const driverImg = PlaceHolderImages.find(img => img.id === 'partner-driver');
    const vendorImg = PlaceHolderImages.find(img => img.id === 'partner-vendor');

  return (
    <section id="partner" className="py-16 lg:py-24 bg-secondary">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold font-headline text-foreground">
            Grow With Eatalyft
          </h2>
          <p className="text-lg text-muted-foreground mt-2 font-body max-w-2xl mx-auto">
            Join our thriving ecosystem of partners and unlock new opportunities for your business and career.
          </p>
        </div>
        <div className="grid md:grid-cols-2 gap-8">
            <Card className="overflow-hidden group bg-card">
                {driverImg && (
                    <Image 
                        src={driverImg.imageUrl}
                        alt={driverImg.description}
                        width={800}
                        height={400}
                        className="w-full h-64 object-cover group-hover:scale-105 transition-transform duration-300"
                        data-ai-hint={driverImg.imageHint}
                    />
                )}
                <CardHeader>
                    <CardTitle className="font-headline text-2xl">Become a Driver or Delivery Agent</CardTitle>
                    <CardDescription>Earn on your own schedule. Be your own boss with the flexibility to drive or deliver when you want.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Button asChild className="group/btn">
                        <Link href="/driver/signup">
                            Sign Up to Drive <ArrowRight className="ml-2 h-5 w-5 transition-transform group-hover/btn:translate-x-1" />
                        </Link>
                    </Button>
                </CardContent>
            </Card>
             <Card className="overflow-hidden group bg-card">
                {vendorImg && (
                    <Image 
                        src={vendorImg.imageUrl}
                        alt={vendorImg.description}
                        width={800}
                        height={400}
                        className="w-full h-64 object-cover group-hover:scale-105 transition-transform duration-300"
                        data-ai-hint={vendorImg.imageHint}
                    />
                )}
                <CardHeader>
                    <CardTitle className="font-headline text-2xl">Become a Vendor Partner</CardTitle>
                    <CardDescription>Expand your reach and grow your business. Tap into our large user base and boost your sales and visibility.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Button asChild className="group/btn">
                        <Link href="/vendor/signup">
                            Register Your Business <ArrowRight className="ml-2 h-5 w-5 transition-transform group-hover/btn:translate-x-1" />
                        </Link>
                    </Button>
                </CardContent>
            </Card>
        </div>
      </div>
    </section>
  );
}

    
