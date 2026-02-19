
'use client';

import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import Link from "next/link";
import { ArrowRight, Car, Store, Truck, Building, Wrench, Baby, BedDouble } from "lucide-react";
import { useUser, useFirestore } from "@/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";

export default function PartnerWithUsSection() {
    const driverImg = PlaceHolderImages.find(img => img.id === 'partner-driver');
    const vendorImg = PlaceHolderImages.find(img => img.id === 'partner-vendor');
    const deliveryImg = PlaceHolderImages.find(img => img.id === 'logistics-bike');
    const busImg = PlaceHolderImages.find(img => img.id === 'partner-bus');
    
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const router = useRouter();

    const handleBecomePartner = async () => {
        if (!user || !firestore) {
            toast({
                title: "Authentication Error",
                description: "You must be logged in to become a partner.",
                variant: "destructive",
            });
            return;
        }

        const vendorRef = doc(firestore, 'vendors', user.uid);
        
        try {
            const docSnap = await getDoc(vendorRef);
            if (docSnap.exists()) {
                toast({
                    title: "Already a Partner",
                    description: "Your account is already registered as a vendor.",
                });
                router.push('/vendor/dashboard');
                return;
            }

            const vendorData = {
                id: user.uid,
                name: `${user.displayName || 'My'}'s Business`,
                address: "To be updated",
                ownerId: user.uid,
                email: user.email,
                phoneNumber: user.phoneNumber || "Not provided",
                status: 'pending_approval',
                isOpen: true,
                isVerified: false,
            };
            await setDoc(vendorRef, vendorData);
            
            toast({
                title: "Registration Successful!",
                description: "Your business has been registered. Redirecting to your dashboard.",
            });

            router.push('/vendor/dashboard');

        } catch (error: any) {
             toast({
                variant: 'destructive',
                title: 'Registration Failed',
                description: error.message || 'An unexpected error occurred.',
            });
        }
    };

    const partnerOptions = [
        {
            id: 'driver',
            title: 'Become a Driver',
            description: 'Earn on your own schedule. Be your own boss with the flexibility to drive when you want.',
            image: driverImg,
            href: '/signup/driver',
            icon: <Car className="size-5 text-primary" />,
            action: null
        },
        {
            id: 'agent',
            title: 'Join the Delivery Fleet',
            description: 'Deliver packages and food orders. A great way to earn with a bike or scooter.',
            image: deliveryImg,
            href: '/signup/delivery',
            icon: <Truck className="size-5 text-primary" />,
            action: null
        },
        {
            id: 'vendor',
            title: 'Become a Vendor Partner',
            description: 'Expand your reach and grow your business. Tap into our large user base.',
            image: vendorImg,
            href: '/vendor/signup',
            icon: <Store className="size-5 text-primary" />,
            action: user ? handleBecomePartner : null
        },
        {
            id: 'hotel',
            title: 'Register Elite Hotel',
            description: 'Connect your property to the Horizon network. Managed high-fidelity bookings instantly.',
            image: { imageUrl: 'https://picsum.photos/seed/hotel/600/400', imageHint: 'luxury hotel' },
            href: '/signup/hotel',
            icon: <BedDouble className="size-5 text-primary" />,
            action: null
        },
        {
            id: 'agency',
            title: 'Register Bus Agency',
            description: 'Digitize your transport fleet and manage inter-city ticketing seamlessly.',
            image: busImg,
            href: '/signup/agency',
            icon: <Building className="size-5 text-primary" />,
            action: null
        },
        {
            id: 'handyman',
            title: 'Join FixHub Pro',
            description: 'Monetize your technical skills. Provide verified repair and maintenance services via our platform.',
            image: { imageUrl: 'https://picsum.photos/seed/handyman/600/400', imageHint: 'technician tools' },
            href: '/signup/handyman',
            icon: <Wrench className="size-5 text-primary" />,
            action: null
        },
        {
            id: 'nanny',
            title: 'Join LyftCare Registry',
            description: 'Offer professional home care and assistance. Be part of a trusted network of verified caregivers.',
            image: { imageUrl: 'https://picsum.photos/seed/care/600/400', imageHint: 'caregiver home' },
            href: '/signup/nanny',
            icon: <Baby className="size-5 text-primary" />,
            action: null
        }
    ];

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

        <Carousel
          opts={{
            align: "start",
            loop: true,
          }}
          className="w-full max-w-6xl mx-auto"
        >
          <CarouselContent className="-ml-4">
            {partnerOptions.map((option) => (
              <CarouselItem key={option.id} className="pl-4 md:basis-1/2 lg:basis-1/3">
                <Card className="overflow-hidden group bg-card h-full flex flex-col border-none shadow-md hover:shadow-xl transition-all duration-300">
                    <div className="relative h-64 w-full overflow-hidden">
                        {option.image && (
                            <Image 
                                src={option.image.imageUrl}
                                alt={option.title}
                                fill
                                className="object-cover group-hover:scale-110 transition-transform duration-700"
                                data-ai-hint={option.image.imageHint}
                            />
                        )}
                        <div className="absolute top-4 left-4 bg-background/90 backdrop-blur-md p-2 rounded-lg shadow-lg">
                            {option.icon}
                        </div>
                    </div>
                    <CardHeader className="flex-1">
                        <CardTitle className="font-headline text-2xl uppercase tracking-tighter">{option.title}</CardTitle>
                        <CardDescription className="text-muted-foreground leading-relaxed font-medium">
                            {option.description}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-0">
                        {option.action ? (
                            <Button onClick={option.action} className="w-full group/btn font-black uppercase tracking-widest text-[10px] h-12 rounded-xl">
                                Register Now <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
                            </Button>
                        ) : (
                            <Button asChild className="w-full group/btn font-black uppercase tracking-widest text-[10px] h-12 rounded-xl">
                                <Link href={option.href}>
                                    Join the Network <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
                                </Link>
                            </Button>
                        )}
                    </CardContent>
                </Card>
              </CarouselItem>
            ))}
          </CarouselContent>
          <div className="flex justify-center gap-4 mt-8">
            <CarouselPrevious className="relative inset-0 translate-y-0" />
            <CarouselNext className="relative inset-0 translate-y-0" />
          </div>
        </Carousel>
      </div>
    </section>
  );
}
