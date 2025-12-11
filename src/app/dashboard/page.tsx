
'use client';

import { useUser, useCollection } from '@/firebase';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Car,
  Utensils,
  Package,
  Bus,
  Wrench,
  User as UserIcon,
  Bell,
  Wallet,
  ShoppingCart,
  MapPin,
} from 'lucide-react';
import Link from 'next/link';
import BottomNav from '@/components/bottom-nav';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useMemoFirebase } from '@/firebase/provider';
import { collection, query } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useEffect, useState } from 'react';

function OffersCarousel() {
  const firestore = useFirestore();
  const offersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'offers'));
  }, [firestore]);

  const { data: offers, isLoading } = useCollection(offersQuery);

  if (isLoading) {
    return <div className="h-56 w-full animate-pulse rounded-lg bg-muted"></div>;
  }
  
  if (!offers || offers.length === 0) {
    return null;
  }

  return (
    <Carousel
      opts={{
        align: 'start',
        loop: true,
      }}
      className="w-full mb-8"
    >
      <CarouselContent>
        {offers.map((offer) => {
          const image = PlaceHolderImages.find((img) => img.id === offer.id) ?? PlaceHolderImages.find(img => img.id === 'offer-1');
          return (
            <CarouselItem key={offer.id}>
              <Card className="overflow-hidden relative text-white">
                {image && (
                  <Image
                    src={image.imageUrl}
                    alt={offer.description}
                    width={800}
                    height={400}
                    className="object-cover w-full h-56"
                    data-ai-hint={image.imageHint}
                  />
                )}
                <div className="absolute inset-0 bg-black/50"/>
                <div className="absolute inset-0 flex flex-col justify-end p-6">
                   <h3 className="text-2xl font-bold font-headline">{offer.title}</h3>
                   <p className="text-sm">{offer.description}</p>
                </div>
              </Card>
            </CarouselItem>
          );
        })}
      </CarouselContent>
      <CarouselPrevious className="left-4" />
      <CarouselNext className="right-4" />
    </Carousel>
  );
}

function GeolocationDisplay() {
  const [location, setLocation] = useState('Fetching location...');

  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        // In a real app, you would use a reverse geocoding service here.
        setLocation('Near You');
      },
      (error) => {
        console.error("Geolocation error:", error);
        setLocation('Location not available');
      }
    );
  }, []);

  return (
    <div className="flex items-center gap-1 text-muted-foreground text-sm">
      <MapPin className="h-4 w-4" />
      <span>{location}</span>
    </div>
  );
}


export default function DashboardPage() {
  const { user, isUserLoading, userError } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (isUserLoading) {
      return; 
    }

    if (userError || !user) {
      router.push('/login');
      return;
    }
    
    // Skip email verification for the admin user
    if (user.email === 'admin@eatalyft.cm') {
        return;
    }

    // For all other users, enforce email verification
    if (!user.emailVerified) {
      router.push('/verify-email');
    }
  }, [user, isUserLoading, userError, router]);


  if (isUserLoading || !user || (user.email !== 'admin@eatalyft.cm' && !user.emailVerified)) {
    return <LoadingSpinner />;
  }


  const getFirstName = (displayName: string | null) => {
    if (!displayName) return 'User';
    return displayName.split(' ')[0];
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <main className="flex-1 p-4 md:p-6 pb-24">
        <div className="container mx-auto">
          <header className="flex justify-between items-center mb-6">
            <div>
              <h1 className="text-3xl font-bold font-headline">
                Welcome, {getFirstName(user.displayName)}!
              </h1>
              <GeolocationDisplay />
            </div>
            <div className="flex items-center gap-2">
               <div className="flex items-center gap-2 rounded-full bg-secondary p-2">
                 <Wallet className="h-5 w-5 text-primary"/>
                 <span className="font-bold text-sm pr-2">₣0.00</span>
               </div>
               <Button variant="ghost" size="icon">
                <Bell className="h-6 w-6" />
                <span className="sr-only">Notifications</span>
              </Button>
              <Button variant="ghost" size="icon">
                <ShoppingCart className="h-6 w-6" />
                <span className="sr-only">Cart</span>
              </Button>
            </div>
          </header>

          
          <OffersCarousel />

          <div className="mb-6">
            <h2 className="text-xl font-bold font-headline mb-4">Services</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              <ServiceButton icon={Car} label="Book a Ride" href="/ride" />
              <ServiceButton icon={Utensils} label="Order Food" href="/food" />
              <ServiceButton icon={Package} label="Send Parcel" href="/parcel" />
              <ServiceButton icon={Bus} label="Book a Bus" href="/bus" />
              <ServiceButton icon={Wrench} label="Find Handyman" href="/handyman" />
            </div>
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}

function ServiceButton({ icon: Icon, label, href }: { icon: React.ElementType, label: string, href: string }) {
  return (
    <Button variant="outline" className="h-24 flex-col gap-2 text-center" asChild>
      <Link href={href}>
        <Icon className="h-8 w-8 text-primary" />
        <span className="text-xs">{label}</span>
      </Link>
    </Button>
  );
}
