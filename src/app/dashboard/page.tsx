'use client';

import { useUser, useCollection } from '@/firebase';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Car,
  Utensils,
  Package,
  Bus,
  Wrench,
  User as UserIcon,
  DollarSign,
  Bell,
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
import { collection, query, where } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';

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


export default function DashboardPage() {
  const { user, isUserLoading, userError } = useUser();
  const router = useRouter();

  if (isUserLoading) {
    return <LoadingSpinner />;
  }

  if (userError || !user) {
    router.push('/login');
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
          <h1 className="text-3xl font-bold font-headline mb-2">
            Welcome, {getFirstName(user.displayName)}!
          </h1>
          <p className="text-muted-foreground mb-8">
            What are we doing today?
          </p>
          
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
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
             <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>My Wallet</CardTitle>
                <DollarSign className="h-6 w-6 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">$0.00</p>
                <p className="text-muted-foreground mb-4">
                  Current balance
                </p>
                <Button variant="secondary">Add Funds</Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Notifications</CardTitle>
                <Bell className="h-6 w-6 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  You have no new notifications.
                </p>
              </CardContent>
            </Card>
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
