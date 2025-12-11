
'use client';
import { useUser, useCollection } from '@/firebase';
import { useFirestore, useMemoFirebase } from '@/firebase/provider';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { Button } from '../ui/button';
import Image from 'next/image';
import { Maximize, ShoppingCart } from 'lucide-react';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';

export function LiveActivity() {
  const { user } = useUser();
  const firestore = useFirestore();
  const mapImage = PlaceHolderImages.find(img => img.id === 'map-background');

  const activeRideQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(
      collection(firestore, `users/${user.uid}/rides`),
      where('status', 'in', ['accepted', 'in progress']),
      orderBy('createdAt', 'desc'),
      limit(1)
    );
  }, [firestore, user]);

  const { data: activeRides, isLoading, error } = useCollection(activeRideQuery);

  if (isLoading) {
    return (
        <section>
            <div className="flex items-center justify-between mb-3 px-1">
                <h3 className="text-foreground text-sm font-bold uppercase tracking-wider">Live Activity</h3>
            </div>
            <div className="h-40 w-full animate-pulse rounded-2xl bg-card"></div>
        </section>
    );
  }
  
  if (!activeRides || activeRides.length === 0) {
    return (
        <section>
            <div className="flex items-center justify-between mb-3 px-1">
                <h3 className="text-foreground text-sm font-bold uppercase tracking-wider">Live Activity</h3>
            </div>
            <div className="relative overflow-hidden rounded-2xl bg-card border border-border shadow-lg p-6 text-center">
                <ShoppingCart className="mx-auto h-10 w-10 text-muted-foreground mb-3"/>
                <h4 className="text-white text-md font-bold leading-tight mb-1">No Active Orders</h4>
                <p className="text-muted-foreground text-sm font-medium">
                    You have no current orders or active rides. <Link href="/ride" className="text-primary hover:underline">Book a ride</Link> or <Link href="/food" className="text-primary hover:underline">order food</Link> to see your live activity here.
                </p>
            </div>
      </section>
    );
  }


  const ride = activeRides[0];
  const driverImage = PlaceHolderImages.find(img => img.id === 'driver-1'); // Mock driver image

  // Mocked progress, replace with real data
  const progress = 75; 

  return (
    <section>
      <div className="flex items-center justify-between mb-3 px-1">
        <h3 className="text-foreground text-sm font-bold uppercase tracking-wider">Live Activity</h3>
      </div>
      <div className="relative overflow-hidden rounded-2xl bg-card border border-border shadow-lg">
        <div className="flex flex-col md:flex-row">
          <div className="flex-1 p-4 flex flex-col justify-between gap-3 relative z-10 bg-gradient-to-r from-card via-card to-transparent">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="animate-pulse relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                </span>
                <span className="text-primary text-xs font-bold tracking-widest uppercase">
                  {ride.status === 'accepted' ? 'Driver Arriving' : 'En Route'}
                </span>
              </div>
              <h4 className="text-white text-lg font-bold leading-tight mb-1 truncate">
                Ride to {ride.dropoffLocation}
              </h4>
              <p className="text-muted-foreground text-sm font-medium">
                Toyota Prius • <span className="text-white">XYZ-1234</span>
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
                <Avatar className="h-10 w-10 border-2 border-secondary">
                    {driverImage && <AvatarImage src={driverImage.imageUrl} />}
                    <AvatarFallback>D</AvatarFallback>
                </Avatar>
              <div className="flex-1">
                <div className="w-full bg-secondary h-1 rounded-full overflow-hidden">
                  <div className="bg-primary h-full rounded-full" style={{ width: `${progress}%` }}></div>
                </div>
                <div className="flex justify-between text-[10px] text-muted-foreground mt-1 font-mono uppercase">
                  <span>Driver</span>
                  <span>4 min</span>
                </div>
              </div>
            </div>
          </div>
          
          <div className="w-full md:w-1/3 h-32 md:h-auto relative bg-secondary">
            {mapImage && 
              <Image 
                src={mapImage.imageUrl}
                alt={mapImage.description}
                fill
                className="object-cover opacity-70"
                data-ai-hint={mapImage.imageHint}
              />
            }
            <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-l from-transparent to-card"></div>
            <Button variant="ghost" size="icon" className="absolute bottom-3 right-3 bg-black/60 backdrop-blur-md text-white h-8 w-8 hover:bg-primary">
              <Maximize className="h-4 w-4"/>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

    