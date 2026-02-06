
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Bell,
  ChevronDown,
  PlaneTakeoff,
  BedDouble,
  ArrowUpDown,
  PlaneLanding,
  Calendar,
  Users,
  Check,
  Search,
  ArrowRight,
  History,
  X,
  Star,
  Map as MapIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useGeolocation } from '@/hooks/use-geolocation';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';

const deals = [
  {
    id: 'deal-1',
    city: 'Tokyo, Japan',
    description: 'Neon lights and futuristic vibes await.',
    originalPrice: 1060,
    discountedPrice: 850,
    discount: '20% OFF',
    image: PlaceHolderImages.find((p) => p.id === 'restaurant-4'),
  },
  {
    id: 'deal-2',
    city: 'Santorini, Greece',
    description: 'Perfect getaway for couples.',
    originalPrice: null,
    discountedPrice: 420,
    discount: null,
    image: PlaceHolderImages.find((p) => p.id === 'restaurant-2'),
  },
];

const hotels = [
    {
        id: 'hotel-1',
        name: 'Grand Hyatt Tokyo',
        rating: 4.9,
        price: 450,
        description: 'Luxury stay in the heart of Roppongi.',
        image: PlaceHolderImages.find(p => p.id === 'restaurant-4'),
    },
    {
        id: 'hotel-2',
        name: 'Mystique Santorini',
        rating: 4.8,
        price: 680,
        description: 'Exclusive cliffside suites.',
        image: PlaceHolderImages.find(p => p.id === 'restaurant-2'),
    }
]

const libraries: ('places')[] = ['places'];

function TravelPageContent() {
  const router = useRouter();
  const { user } = useUser();
  const [activeTab, setActiveTab] = useState('Flights');
  const [tripType, setTripType] = useState('Round Trip');
  const [stayType, setStayType] = useState('All Stays');
  const { location } = useGeolocation();
  const [address, setAddress] = useState('Locating...');

  useEffect(() => {
    if (location && window.google) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          setAddress(results[0].formatted_address.split(',').slice(0, 2).join(', '));
        } else {
          setAddress('Current Location');
        }
      });
    }
  }, [location]);

  const getInitials = (displayName: string | null) => {
    if (!displayName) return 'U';
    const names = displayName.split(' ');
    return `${names[0]?.[0] ?? ''}${
      names[names.length - 1]?.[0] ?? ''
    }`.toUpperCase();
  };

  const renderFlightsTab = () => (
    <>
      <div className="px-4 space-y-4">
        <RadioGroup
          value={tripType}
          onValueChange={setTripType}
          className="flex flex-wrap gap-2"
        >
          {['Round Trip', 'One Way', 'Multi-city'].map((type) => (
            <Label
              key={type}
              className={cn(
                'relative h-9 cursor-pointer items-center justify-center rounded-full border px-4 text-xs font-bold tracking-wide text-muted-foreground transition-all flex',
                tripType === type &&
                  'border-primary bg-secondary text-foreground'
              )}
            >
              {type}
              <RadioGroupItem value={type} className="sr-only" />
            </Label>
          ))}
        </RadioGroup>

        <div className="relative flex flex-col gap-3 pt-2">
          <div className="relative group">
            <PlaneTakeoff className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <div className="absolute left-12 top-1/2 -translate-y-1/2 h-6 w-[1px] bg-border"></div>
            <Input
              className="pl-14 pr-16 py-6 text-base font-semibold rounded-2xl"
              placeholder="From where?"
              defaultValue="LHR London Heathrow"
            />
            <div className="absolute inset-y-0 right-4 flex items-center">
              <span className="text-[10px] font-bold tracking-wider text-muted-foreground bg-background border px-2 py-1 rounded">
                LON
              </span>
            </div>
          </div>
          <div className="absolute top-1/2 right-4 -translate-y-1/2 z-10">
            <Button
              size="icon"
              variant="default"
              className="rounded-full h-9 w-9 border-2 border-background shadow-lg active:rotate-180"
            >
              <ArrowUpDown className="h-4 w-4" />
            </Button>
          </div>
          <div className="relative group">
            <PlaneLanding className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <div className="absolute left-12 top-1/2 -translate-y-1/2 h-6 w-[1px] bg-border"></div>
            <Input
              className="pl-14 pr-16 py-6 text-base font-semibold rounded-2xl"
              placeholder="To where?"
              defaultValue="JFK New York"
            />
            <div className="absolute inset-y-0 right-4 flex items-center">
              <span className="text-[10px] font-bold tracking-wider text-muted-foreground bg-background border px-2 py-1 rounded">
                NYC
              </span>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <div className="relative flex-1 group">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground group-hover:text-primary" />
            <Input
              className="pl-10 text-sm font-medium rounded-xl h-12"
              readOnly
              value="Oct 12 - Oct 16"
            />
          </div>
          <div className="relative flex-1 group">
            <Users className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground group-hover:text-primary" />
            <Input
              className="pl-10 text-sm font-medium rounded-xl h-12"
              readOnly
              value="1 Adult, Economy"
            />
          </div>
        </div>

        <label className="flex items-center gap-3 px-1 py-1 cursor-pointer group">
          <div className="relative flex items-center justify-center h-5 w-5">
            <Input
              type="checkbox"
              className="peer h-5 w-5 cursor-pointer appearance-none rounded border-2 border-border bg-transparent checked:border-primary checked:bg-primary"
            />
            <Check className="absolute h-4 w-4 text-white opacity-0 peer-checked:opacity-100" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-medium group-hover:text-primary">
              Sync ride with EATALYFT
            </span>
            <span className="text-[10px] text-muted-foreground">
              Auto-book a ride to the airport
            </span>
          </div>
        </label>

        <Button className="w-full h-14 rounded-2xl text-base font-bold gap-2 group mt-2 shadow-lg shadow-primary/25">
          <Search className="group-hover:animate-pulse" />
          Search Flights
        </Button>
      </div>
      <div className="h-8"></div>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between px-4">
          <h3 className="text-xl font-bold">Exclusive Deals</h3>
          <Link
            href="#"
            className="text-sm font-bold text-primary hover:underline"
          >
            View All
          </Link>
        </div>
        <div className="flex overflow-x-auto no-scrollbar px-4 gap-4 pb-4 snap-x">
          {deals.map((deal) => (
            <div
              key={deal.id}
              className="relative shrink-0 w-64 h-80 rounded-2xl overflow-hidden snap-center group cursor-pointer shadow-xl"
            >
              {deal.image && (
                <Image
                  src={deal.image.imageUrl}
                  alt={deal.city}
                  fill
                  className="object-cover transition-transform duration-[length:700ms] group-hover:scale-110"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-background via-black/20 to-transparent"></div>
              {deal.discount && (
                <div className="absolute top-3 left-3 bg-primary/90 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10 shadow-lg">
                  <span className="text-xs font-bold text-white tracking-wide">
                    {deal.discount}
                  </span>
                </div>
              )}
              <div className="absolute bottom-4 left-4 right-4">
                <h4 className="text-xl font-bold text-white mb-1">
                  {deal.city}
                </h4>
                <p className="text-xs text-gray-300 mb-3 line-clamp-2 font-medium">
                  {deal.description}
                </p>
                <div className="flex items-center justify-between">
                  <div>
                    {deal.originalPrice && (
                      <span className="text-xs text-gray-400 line-through block">
                        ₣{deal.originalPrice.toLocaleString()}
                      </span>
                    )}
                    <span className="text-2xl font-bold text-white">
                      ₣{deal.discountedPrice.toLocaleString()}
                    </span>
                  </div>
                  <Button
                    size="icon"
                    className="rounded-full h-10 w-10 bg-white text-black hover:bg-primary hover:text-white"
                  >
                    <ArrowRight className="h-5 w-5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );

  const renderHotelsTab = () => (
    <>
        <div className="px-4 space-y-4">
            <RadioGroup value={stayType} onValueChange={setStayType} className="flex flex-wrap gap-2">
                {['All Stays', 'Hotels', 'Resorts', 'Villas'].map(type => (
                    <Label key={type} className={cn("relative h-9 cursor-pointer items-center justify-center rounded-full border px-4 text-xs font-bold tracking-wide text-muted-foreground transition-all flex", stayType === type && "border-primary bg-secondary text-foreground")}>
                        {type}
                        <RadioGroupItem value={type} className="sr-only"/>
                    </Label>
                ))}
            </RadioGroup>

             <div className="relative pt-2">
                <div className="relative group">
                    <BedDouble className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors"/>
                    <Input className="pl-14 pr-16 py-6 text-base font-semibold rounded-2xl" placeholder="City, hotel or area" defaultValue={address} />
                    <div className="absolute inset-y-0 right-4 flex items-center">
                        <Button variant="ghost" size="icon" className="flex items-center justify-center p-2 rounded-full hover:bg-white/5 text-primary transition-colors">
                            <MapIcon className="h-5 w-5"/>
                        </Button>
                    </div>
                </div>
            </div>

            <div className="flex gap-3">
                 <div className="relative flex-1 group">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground group-hover:text-primary"/>
                    <Input className="pl-10 text-sm font-medium rounded-xl h-12" readOnly value="Oct 24 - Oct 28"/>
                </div>
                <div className="relative flex-1 group">
                     <Users className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground group-hover:text-primary"/>
                    <Input className="pl-10 text-sm font-medium rounded-xl h-12" readOnly value="2 Guests, 1 Room"/>
                </div>
            </div>

            <label className="flex items-center gap-3 px-1 py-1 cursor-pointer group">
                <div className="relative flex items-center justify-center h-5 w-5">
                    <Input type="checkbox" className="peer h-5 w-5 cursor-pointer appearance-none rounded border-2 border-border bg-transparent checked:border-primary checked:bg-primary" />
                    <Check className="absolute h-4 w-4 text-white opacity-0 peer-checked:opacity-100"/>
                </div>
                <div className="flex flex-col">
                    <span className="text-sm font-medium group-hover:text-primary">Add airport transfer</span>
                    <span className="text-[10px] text-muted-foreground">Auto-book a ride to the hotel</span>
                </div>
            </label>

             <Button className="w-full h-14 rounded-2xl text-base font-bold gap-2 group mt-2 shadow-lg shadow-primary/25">
                <Search className="group-hover:animate-pulse" />
                Search Hotels
            </Button>
        </div>

        <div className="h-8"></div>
        
        <div className="flex flex-col gap-4">
             <div className="flex items-center justify-between px-4">
                <h3 className="text-xl font-bold">Top Rated Stays</h3>
                <Link href="#" className="text-sm font-bold text-primary hover:underline">View All</Link>
             </div>
             <div className="flex overflow-x-auto no-scrollbar px-4 gap-4 pb-4 snap-x">
                {hotels.map(hotel => (
                     <div key={hotel.id} className="relative shrink-0 w-64 h-80 rounded-2xl overflow-hidden snap-center group cursor-pointer shadow-xl">
                        {hotel.image && <Image src={hotel.image.imageUrl} alt={hotel.name} fill className="object-cover transition-transform duration-[length:700ms] group-hover:scale-110" />}
                        <div className="absolute inset-0 bg-gradient-to-t from-background via-black/20 to-transparent"></div>
                        
                        <div className="absolute top-3 left-3 bg-primary/90 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10 shadow-lg flex items-center gap-1">
                           <Star className="text-yellow-300 fill-current h-4 w-4" />
                           <span className="text-xs font-bold text-white tracking-wide">{hotel.rating}</span>
                        </div>
                        
                        <div className="absolute bottom-4 left-4 right-4">
                             <h4 className="text-xl font-bold">{hotel.name}</h4>
                             <p className="text-xs text-gray-300 mb-3 line-clamp-2 font-medium">{hotel.description}</p>
                             <div className="flex items-center justify-between">
                                 <div>
                                    <span className="text-xs text-gray-400 block">per night</span>
                                    <span className="text-2xl font-bold text-white">₣{hotel.price.toLocaleString()}</span>
                                 </div>
                                 <Button size="icon" className="rounded-full h-10 w-10 bg-white text-black hover:bg-primary hover:text-white">
                                    <ArrowRight className="h-5 w-5"/>
                                 </Button>
                             </div>
                        </div>
                    </div>
                ))}
             </div>
        </div>

    </>
  )

  return (
    <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden pb-24">
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-transparent bg-background/95 p-4 pb-2 backdrop-blur-md dark:border-white/5">
        <div className="flex items-center gap-3">
          <Avatar className="h-10 w-10 border-2 border-primary">
            <AvatarImage
              src={user?.photoURL ?? ''}
              alt={user?.displayName ?? 'User'}
            />
            <AvatarFallback>{getInitials(user?.displayName ?? null)}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-xs font-medium text-muted-foreground">
              Hello, {user?.displayName?.split(' ')[0]}
            </span>
            <div className="group flex cursor-pointer items-center gap-1">
              <span className="text-sm font-bold leading-tight">
                {address}
              </span>
              <ChevronDown className="h-4 w-4 text-primary" />
            </div>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="relative rounded-full bg-secondary text-foreground hover:bg-muted"
        >
          <Bell />
          <span className="absolute right-2.5 top-2 h-2 w-2 rounded-full border border-background bg-primary"></span>
        </Button>
      </header>

      <main className="flex-1">
        <div className="px-4 py-4 pt-6">
          <h2 className="text-[32px] font-extrabold leading-tight tracking-tight">
            {activeTab === 'Flights' ? 'Where to next?' : 'Find your stay'}
          </h2>
        </div>

        <div className="px-4 pb-6">
          <RadioGroup
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex h-14 w-full items-center justify-center rounded-2xl bg-secondary p-1.5"
          >
            <Label
              className={cn(
                'relative flex h-full grow cursor-pointer items-center justify-center gap-2 rounded-xl px-2 text-muted-foreground transition-all has-[:checked]:text-white',
                activeTab === 'Flights' &&
                  'bg-primary text-white shadow-lg shadow-primary/30'
              )}
            >
              <PlaneTakeoff />
              <span className="text-sm font-bold tracking-wide">Flights</span>
              <RadioGroupItem value="Flights" className="sr-only" />
            </Label>
            <Label
              className={cn(
                'relative flex h-full grow cursor-pointer items-center justify-center gap-2 rounded-xl px-2 text-muted-foreground transition-all has-[:checked]:text-white',
                activeTab === 'Hotels' &&
                  'bg-primary text-white shadow-lg shadow-primary/30'
              )}
            >
              <BedDouble />
              <span className="text-sm font-bold tracking-wide">Hotels</span>
              <RadioGroupItem value="Hotels" className="sr-only" />
            </Label>
          </RadioGroup>
        </div>

        {activeTab === 'Flights' ? renderFlightsTab() : renderHotelsTab()}
        
        <div className="px-4 mt-4 mb-6">
            <h3 className="text-xl font-bold mb-4">Recent Searches</h3>
            <div className="flex flex-col gap-3">
                <div className="flex items-center bg-secondary p-3 rounded-2xl border border-transparent hover:border-border cursor-pointer group">
                    <div className="h-12 w-12 rounded-xl bg-card flex items-center justify-center shrink-0 group-hover:bg-primary text-muted-foreground group-hover:text-white">
                        <History />
                    </div>
                    <div className="ml-4 flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-sm font-bold">London (LHR)</span>
                            <ArrowRight className="h-3 w-3 text-muted-foreground"/>
                            <span className="text-sm font-bold">Paris (CDG)</span>
                        </div>
                        <span className="text-xs text-muted-foreground font-medium">Oct 24 • 1 Adult • Economy</span>
                    </div>
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white">
                        <X className="h-5 w-5" />
                    </Button>
                </div>
                 <div className="flex items-center bg-secondary p-3 rounded-2xl border border-transparent hover:border-border cursor-pointer group">
                    <div className="h-12 w-12 rounded-xl bg-card flex items-center justify-center shrink-0 group-hover:bg-primary text-muted-foreground group-hover:text-white">
                        <BedDouble />
                    </div>
                    <div className="ml-4 flex-1">
                        <h4 className="text-sm font-bold">Burj Al Arab</h4>
                        <span className="text-xs text-muted-foreground font-medium">Dubai • Nov 12 - Nov 15</span>
                    </div>
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white">
                        <X className="h-5 w-5" />
                    </Button>
                </div>
            </div>
        </div>

      </main>
      <BottomNav />
    </div>
  );
}

const libraries: ('places')[] = ['places'];
export default function TravelPage() {
  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  if (loadError) return <div className="p-8 text-center uppercase font-black">Map Module Failed</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return <TravelPageContent />;
}
