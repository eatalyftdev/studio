
'use client';

import { useUser, useCollection } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import BottomNav from '@/components/bottom-nav';
import { useFirestore } from '@/firebase/provider';
import { useMemoFirebase } from '@/firebase/provider';
import { collection, query } from 'firebase/firestore';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Star } from 'lucide-react';
import Link from 'next/link';

export default function FoodPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  const restaurantsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'restaurants'));
  }, [firestore, user]);

  const { data: restaurants, isLoading: areRestaurantsLoading } = useCollection(restaurantsQuery);

  if (isUserLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <main className="flex-1 p-4 md:p-8 lg:p-12 pb-24">
        <div className="container mx-auto">
          <Card>
            <CardHeader>
              <CardTitle className="text-3xl font-bold font-headline">Order Food (Eatz)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {areRestaurantsLoading && Array.from({ length: 3 }).map((_, i) => (
                  <Card key={i}><div className="h-64 w-full animate-pulse rounded-lg bg-muted"></div></Card>
                ))}
                {restaurants?.map((restaurant) => {
                   const image = PlaceHolderImages.find((img) => img.id === restaurant.id);
                  return (
                  <Link key={restaurant.id} href={`/food/${restaurant.id}`}>
                    <Card  className="overflow-hidden group">
                      {image && (
                        <Image
                          src={image.imageUrl}
                          alt={restaurant.name}
                          width={600}
                          height={400}
                          className="object-cover w-full h-48 transition-transform duration-300 group-hover:scale-105"
                          data-ai-hint={image.imageHint}
                        />
                      )}
                      <div className="p-4">
                        <h3 className="text-lg font-bold font-headline">{restaurant.name}</h3>
                        <p className="text-sm text-muted-foreground">{restaurant.location}</p>
                         <div className="flex items-center gap-1 mt-2">
                            <Star className="h-5 w-5 text-yellow-400 fill-yellow-400" />
                            <span className="font-semibold">{restaurant.rating}</span>
                          </div>
                      </div>
                    </Card>
                   </Link>
                )})}
                 {!areRestaurantsLoading && !restaurants?.length && (
                    <p className="text-center text-muted-foreground col-span-full">No restaurants found.</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
