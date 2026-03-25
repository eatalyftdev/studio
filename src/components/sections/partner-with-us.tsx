'use client';

import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import Link from "next/link";
import { ArrowRight, Car, Store, Truck, Building, Wrench, Baby, BedDouble, Share2 } from "lucide-react";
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

        } catch (error) {
             toast({
                variant: 'destructive',
                title: 'Registration Failed',
                description: (error as Error).message || 'An unexpected error occurred.',
            });
        }
    };

    const partnerOptions = [
        {
            id: 'driver',
            title: 'Become a Pilot',
            description: 'Earn on your terms. Join Cameroon\'s elite mobility grid.',
            image: driverImg,
            href: '/signup/driver',
            icon: <Car className="size-5 text-primary" />,
            action: null
        },
        {
            id: 'agent',
            title: 'Join the Fleet',
            description: 'Deliver food and parcels across the city hub.',
            image: deliveryImg,
            href: '/signup/delivery',
            icon: <Truck className="size-5 text-primary" />,
            action: null
        },
        {
            id: 'influencer',
            title: 'Creator Protocol',
            description: 'Monetize your network. Earn commissions on every mission.',
            image: { imageUrl: 'https://images.unsplash.com/photo-1557804506-669a67965ba0?q=80&w=1080&auto=format&fit=crop', imageHint: 'influencer marketing' },
            href: '/signup/influencer',
            icon: <Share2 className="size-5 text-primary" />,
            action: null
        },
        {
            id: 'vendor',
            title: 'Become a Vendor',
            description: 'Expand your reach. Tap into our national user base.',
            image: vendorImg,
            href: '/vendor/signup',
            icon: <Store className="size-5 text-primary" />,
            action: user ? handleBecomePartner : null
        },
        {
            id: 'hotel',
            title: 'Register Elite Hotel',
            description: 'Connect your property to the global stay manifest.',
            image: { imageUrl: 'https://picsum.photos/seed/hotel/600/400', imageHint: 'luxury hotel' },
            href: '/signup/hotel',
            icon: <BedDouble className="size-5 text-primary" />,
            action: null
        },
        {
            id: 'agency',
            title: 'Register Bus Agency',
            description: 'Digitize your transport fleet and ticketing.',
            image: busImg,
            href: '/signup/agency',
            icon: <Building className="size-5 text-primary" />,
            action: null
        },
        {
            id: 'handyman',
            title: 'Join FixHub Pro',
            description: 'Monetize your technical precision.',
            image: { imageUrl: 'https://picsum.photos/seed/handyman/600/400', imageHint: 'technician tools' },
            href: '/signup/handyman',
            icon: <Wrench className="size-5 text-primary" />,
            action: null
        },
        {
            id: 'nanny',
            title: 'LyftCare Registry',
            description: 'Offer professional home care and assistance.',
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
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest mb-4">
            Partner Node Entry
          </div>
          <h2 className="text-4xl md:text-5xl font-black font-headline text-foreground uppercase tracking-tight">
            Grow With <span className="text-primary">Eatalyft</span>
          </h2>
          <p className="text-lg text-muted-foreground mt-4 font-medium max-w-2xl mx-auto uppercase tracking-widest text-xs opacity-60">
            Join our thriving ecosystem of professional partners.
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
                <Card className="overflow-hidden group bg-card h-full flex flex-col border-none shadow-md hover:shadow-xl transition-all duration-700 rounded-[2.5rem]">
                    <div className="relative h-64 w-full overflow-hidden">
                        {option.image && (
                            <Image 
                                src={option.image.imageUrl}
                                alt={option.title}
                                fill
                                className="object-cover group-hover:scale-110 transition-transform duration-1000"
                                data-ai-hint={option.image.imageHint}
                            />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-card via-transparent to-transparent opacity-60"></div>
                        <div className="absolute top-6 left-6 bg-background/90 backdrop-blur-md p-2.5 rounded-2xl shadow-xl border border-white/10">
                            {option.icon}
                        </div>
                    </div>
                    <CardHeader className="flex-1 p-8">
                        <CardTitle className="font-black text-2xl uppercase tracking-tighter group-hover:text-primary transition-colors">{option.title}</CardTitle>
                        <CardDescription className="text-muted-foreground leading-relaxed font-medium uppercase tracking-widest text-[10px] opacity-60 mt-2">
                            {option.description}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-8 pt-0">
                        {option.action ? (
                            <Button onClick={option.action} className="w-full group/btn font-black uppercase tracking-widest text-[10px] h-14 rounded-2xl shadow-xl shadow-primary/20">
                                Register Hub <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
                            </Button>
                        ) : (
                            <Button asChild className="w-full group/btn font-black uppercase tracking-widest text-[10px] h-14 rounded-2xl shadow-xl shadow-primary/20">
                                <Link href={option.href}>
                                    Initialize Node <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
                                </Link>
                            </Button>
                        )}
                    </CardContent>
                </Card>
              </CarouselItem>
            ))}
          </CarouselContent>
          <div className="flex justify-center gap-4 mt-12">
            <CarouselPrevious className="relative inset-0 translate-y-0 h-12 w-12 rounded-xl bg-background border-border hover:bg-primary hover:text-white transition-all shadow-sm" />
            <CarouselNext className="relative inset-0 translate-y-0 h-12 w-12 rounded-xl bg-background border-border hover:bg-primary hover:text-white transition-all shadow-sm" />
          </div>
        </Carousel>
      </div>
    </section>
  );
}
