
'use client';

import { useUser, useCollection } from '@/firebase';
import { useRouter } from 'next/navigation';
import {
  Card,
} from '@/components/ui/card';
import BottomNav from '@/components/bottom-nav';
import { useFirestore } from '@/firebase/provider';
import { useMemoFirebase } from '@/firebase/provider';
import { collection, query, limit } from 'firebase/firestore';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import {
  Star,
  ShoppingBag,
  Search,
  SlidersHorizontal,
  Flame,
  Clock,
  Tag,
  Bike,
  Salad,
  ChevronDown,
  MapPin,
} from 'lucide-react';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from '@/components/ui/carousel';
import { useGeolocation } from '@/hooks/use-geolocation';
import { useState, useEffect, useMemo } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';
import { haversineDistance } from '@/lib/utils';
import { useCart } from '@/context/cart-context';


type Restaurant = {
  id: string;
  name: string;
  rating: number;
  discount?: string;
  address: string;
  slogan?: string;
  location?: {
    latitude: number;
    longitude: number;
  };
  distance?: number; // Add distance property
};


const categories = [
  { label: 'Trending', icon: Flame },
  { label: 'Fastest', icon: Clock },
  { label: 'Offers', icon: Tag },
  { label: 'Burger', icon: Bike },
  { label: 'Sushi', icon: Salad },
];

const libraries: ('places')[] = ['places'];

function FoodPageContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { location } = useGeolocation();
  const [address, setAddress] = useState('Locating...');
  const { cartCount } = useCart();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  useEffect(() => {
    if (location && window.google) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          setAddress(results[0].formatted_address);
        } else {
          setAddress('Current Location');
        }
      });
    }
  }, [location]);

  const restaurantsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'restaurants'));
  }, [firestore]);

  const trendingQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'restaurants'), limit(5)); // Example logic for trending
  }, [firestore]);

  const { data: restaurants, isLoading: areRestaurantsLoading } =
    useCollection(restaurantsQuery);
  const { data: trendingRestaurants, isLoading: areTrendingLoading } =
    useCollection(trendingQuery);
    
  const sortedRestaurants = useMemo(() => {
    if (!restaurants || !location) return restaurants || [];
    
    const restaurantsWithDistance = restaurants.map(r => {
        if (r.location?.latitude && r.location?.longitude) {
            const distance = haversineDistance(location, r.location);
            return { ...r, distance };
        }
        return { ...r, distance: Infinity }; // Restaurants without location go to the end
    });

    return restaurantsWithDistance.sort((a, b) => a.distance - b.distance);

  }, [restaurants, location]);


  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }


  return (
    <div className="flex min-h-screen flex-col bg-background pb-24">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur-md">
        <div className="flex items-center justify-between gap-4 p-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <MapPin />
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Delivering to
              </span>
              <div className="group flex cursor-pointer items-center gap-1">
                <h2 className="truncate text-base font-bold leading-tight">
                  {address}
                </h2>
                <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-hover:translate-y-0.5" />
              </div>
            </div>
          </div>
          <Button
            variant="outline"
            size="icon"
            className="relative h-10 w-10 shrink-0 rounded-full"
            asChild
          >
            <Link href="/cart">
                <ShoppingBag />
                {cartCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-background bg-primary text-[10px] font-bold text-white">
                        {cartCount}
                    </span>
                )}
            </Link>
          </Button>
        </div>
        <div className="px-4 pb-3">
          <div className="group relative">
            <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" />
            <Input
              className="h-12 w-full rounded-xl border-none bg-card pl-10 pr-12 shadow-sm"
              placeholder="Search restaurants, cravings..."
            />
            <div className="absolute inset-y-0 right-0 flex items-center pr-2">
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-lg"
              >
                <SlidersHorizontal className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="snap-x overflow-x-auto py-4 scrollbar-hide">
        <div className="flex gap-3 px-4">
          {categories.map((cat, i) => (
            <Button
              key={cat.label}
              variant={i === 0 ? 'default' : 'secondary'}
              className="shrink-0 snap-start rounded-full shadow-lg shadow-primary/20"
            >
              <cat.icon className="mr-2 h-4 w-4" />
              {cat.label}
            </Button>
          ))}
        </div>
      </div>

      <main className="flex-1 space-y-8 px-4">
        {/* Promo Banner could be here */}

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-bold">Trending</h3>
            <Link
              href="#"
              className="text-sm font-medium text-primary hover:underline"
            >
              See All
            </Link>
          </div>
          <Carousel
            opts={{
              align: 'start',
              dragFree: true,
            }}
            className="-mx-2"
          >
            <CarouselContent>
              {(areTrendingLoading
                ? Array.from({ length: 3 })
                : trendingRestaurants
              )?.map((restaurant, i) => (
                <CarouselItem
                  key={restaurant?.id || i}
                  className="basis-4/5 md:basis-1/3"
                >
                  {restaurant ? (
                    <Link
                      href={`/food/${restaurant.id}`}
                      className="p-2 block group"
                    >
                      <Card className="overflow-hidden">
                        <div className="relative h-36 w-full">
                          <Image
                            src={
                              PlaceHolderImages.find(
                                (img) => img.id === restaurant.id
                              )?.imageUrl || ''
                            }
                            alt={restaurant.name}
                            fill
                            className="object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <Badge className="absolute left-3 top-3 flex items-center gap-1">
                            <Star className="h-3 w-3" />
                            {restaurant.rating}
                          </Badge>
                        </div>
                        <div className="p-3">
                          <h4 className="font-bold">{restaurant.name}</h4>
                          <p className="truncate text-xs text-muted-foreground">
                            {restaurant.address}
                          </p>
                        </div>
                      </Card>
                    </Link>
                  ) : (
                    <div className="p-2">
                       <Card className="h-56 w-full animate-pulse bg-card"></Card>
                    </div>
                  )}
                </CarouselItem>
              ))}
            </CarouselContent>
          </Carousel>
        </section>

        <section>
          <h3 className="mb-4 text-lg font-bold">All Restaurants</h3>
          <div className="flex flex-col gap-4">
            {(areRestaurantsLoading
              ? Array.from({ length: 4 })
              : sortedRestaurants
            )?.map((restaurant, i) => (
               <Link key={restaurant?.id || i} href={restaurant ? `/food/${restaurant.id}` : '#'}>
                <Card className="flex gap-4 p-3 transition-transform active:scale-[0.99]">
                 { restaurant ? (
                  <>
                  <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg">
                    <Image
                      src={
                        PlaceHolderImages.find(
                          (img) => img.id === restaurant.id
                        )?.imageUrl || ''
                      }
                      alt={restaurant.name}
                      fill
                      className="object-cover"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-center">
                    <div className="flex w-full items-start justify-between">
                      <h4 className="font-bold">{restaurant.name}</h4>
                      <Badge variant="secondary" className="flex items-center gap-0.5">
                        <Star className="h-3 w-3" />
                        {restaurant.rating}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {restaurant.address}
                    </p>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex items-center gap-1 text-xs font-bold">
                        <Clock className="h-3 w-3" />
                        15-25 min
                      </div>
                      <span className="h-1 w-1 rounded-full bg-border"></span>
                       {restaurant.distance && restaurant.distance !== Infinity ? (
                          <div className="flex items-center gap-1 text-xs font-bold">
                               <MapPin className="h-3 w-3" />
                               {restaurant.distance.toFixed(1)} km away
                          </div>
                       ) : (
                          <div className="text-xs text-muted-foreground">
                            No fee
                          </div>
                       )}
                    </div>
                  </div>
                  </>
                  ) : (
                    <div className="flex gap-4 w-full">
                       <div className="h-24 w-24 shrink-0 rounded-lg bg-card animate-pulse"></div>
                       <div className="flex-1 space-y-2 py-1">
                          <div className="h-4 w-3/4 rounded bg-card animate-pulse"></div>
                          <div className="h-3 w-1/2 rounded bg-card animate-pulse"></div>
                           <div className="h-3 w-1/4 rounded bg-card animate-pulse"></div>
                       </div>
                    </div>
                  )
                 }
                </Card>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

export default function FoodPage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const { isLoaded, loadError } = useLoadScript({
      googleMapsApiKey: apiKey ?? '',
      libraries
  });

  if (loadError) {
      return (
          <div className="flex min-h-screen items-center justify-center">
              <p>Error loading maps. Please check your API key.</p>
          </div>
      );
  }
  
  if (!apiKey) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4 text-center">
        <p>Google Maps API key is missing. Please add it to your environment variables to enable location services.</p>
      </div>
    );
  }

  if (!isLoaded) {
    return <LoadingSpinner />;
  }

  return <FoodPageContent />;
}

