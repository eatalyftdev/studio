'use client';

/**
 * @fileOverview Ride Onboarding / Service Selection.
 * Customers choose between Cars (active) and Bikes (coming soon) before
 * entering the actual booking flow at /ride/book.
 */

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { GoogleMap, useLoadScript, MarkerF, Autocomplete } from '@react-google-maps/api';
import { ArrowRight, Bike, Car, ChevronRight, Grid3X3, MapPin, Navigation, Search } from 'lucide-react';
import { useGeolocation } from '@/hooks/use-geolocation';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';

const libraries: ('places')[] = ['places'];

const lightMapStyle = [
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#f6f6f4' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#dbe9f1' }] },
];

const darkMapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#120505' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#120505' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#d1c1c0' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#341818' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a0303' }] },
];

function RideOnboardingContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { location } = useGeolocation();
  const { toast } = useToast();
  const [cityName, setCityName] = useState<string>('Locating...');
  const [searchValue, setSearchValue] = useState('');
  const [isDark, setIsDark] = useState(false);
  const [destinationAutocomplete, setDestinationAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);

  const userRef = useMemoFirebase(
    () => (firestore && user ? doc(firestore, 'users', user.uid) : null),
    [firestore, user]
  );
  const { data: profile } = useDoc<{ firstName?: string; lastName?: string; photoURL?: string }>(userRef);

  useEffect(() => {
    setIsDark((localStorage.getItem('theme') || 'light') === 'dark');
    if (!isUserLoading && !user) router.push('/login');
  }, [isUserLoading, user, router]);

  useEffect(() => {
    if (!location || !window.google) return;
    const geocoder = new window.google.maps.Geocoder();
    geocoder.geocode(
      { location: { lat: location.latitude, lng: location.longitude } },
      (results, status) => {
        if (status === 'OK' && results && results[0]) {
          const city = results[0].address_components.find((c: any) =>
            c.types.includes('locality') || c.types.includes('sublocality')
          );
          setCityName(city?.long_name || results[0].formatted_address.split(',')[0]);
        } else {
          setCityName('Cameroon Hub');
        }
      }
    );
  }, [location]);

  if (isUserLoading) return <LoadingSpinner />;
  if (!user) return null;

  const firstName = profile?.firstName || user.displayName?.split(' ')[0] || 'there';
  const photoURL = profile?.photoURL || user.photoURL || '';

  const initials = (() => {
    const name = profile?.firstName ? `${profile.firstName} ${profile.lastName || ''}` : user.displayName || 'U';
    const parts = name.split(' ');
    return `${parts[0]?.[0] || ''}${parts.length > 1 ? parts[parts.length - 1][0] : ''}`.toUpperCase() || 'U';
  })();

  const center = location
    ? { lat: location.latitude, lng: location.longitude }
    : { lat: 4.04, lng: 9.7 };

  const handleCars = () => router.push('/ride/book');

  const handleBikes = () => {
    toast({
      title: 'Service Coming Soon',
      description: 'Bike rides are being added to the EataLyft grid. Stay tuned.',
    });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    if (q) router.push(`/ride/book?dropoff=${encodeURIComponent(q)}`);
    else router.push('/ride/book');
  };

  const handleDestinationSelected = () => {
    if (!destinationAutocomplete) return;
    const place = destinationAutocomplete.getPlace();
    const address = place.formatted_address || place.name || searchValue.trim();
    if (!address) return;
    const params = new URLSearchParams({ dropoff: address });
    if (place.geometry?.location) {
      params.set('dlat', String(place.geometry.location.lat()));
      params.set('dlng', String(place.geometry.location.lng()));
    }
    router.push(`/ride/book?${params.toString()}`);
  };

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-background text-foreground">
      {/* Map Background */}
      <div className="absolute inset-0 z-0">
        <GoogleMap
          mapContainerStyle={{ width: '100%', height: '100%' }}
          center={center}
          zoom={15}
          options={{
            disableDefaultUI: true,
            zoomControl: false,
            styles: isDark ? darkMapStyle : lightMapStyle,
            gestureHandling: 'none',
            clickableIcons: false,
          }}
        >
          {location && (
            <MarkerF
              position={{ lat: location.latitude, lng: location.longitude }}
              icon={{ url: '/user-location-marker.svg', scaledSize: new window.google.maps.Size(36, 36) }}
            />
          )}
        </GoogleMap>
        {/* Soft fades */}
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-background/70 to-transparent pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-background via-background/80 to-transparent pointer-events-none" />
      </div>

      {/* Apple-Safe Sticky Header */}
      <header className="sticky top-0 z-30 w-full pt-safe">
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <Link href="/profile" className="active:scale-95 transition-transform">
            <div className="size-12 rounded-full p-0.5 bg-background shadow-lg ring-2 ring-primary/20 overflow-hidden">
              <Avatar className="size-full">
                <AvatarImage src={photoURL} alt={firstName} />
                <AvatarFallback className="font-black bg-secondary text-primary text-xs">{initials}</AvatarFallback>
              </Avatar>
            </div>
          </Link>

          <div className="flex flex-col items-center gap-0.5 bg-background/80 backdrop-blur-xl px-4 py-2 rounded-2xl border border-border/40 shadow-md">
            <div className="flex items-center gap-1.5">
              <Navigation className="size-3 text-primary" />
              <span className="text-[9px] font-black uppercase tracking-[0.25em] text-muted-foreground">Your location</span>
            </div>
            <span className="text-[13px] font-black uppercase tracking-tighter text-foreground truncate max-w-[180px]">
              {cityName}
            </span>
          </div>

          <Link href="/services" className="active:scale-95 transition-transform">
            <div className="size-12 rounded-2xl bg-background shadow-lg flex items-center justify-center border border-border/40">
              <Grid3X3 className="size-5 text-foreground" />
            </div>
          </Link>
        </div>
      </header>

      {/* Bottom Sheet */}
      <div className="absolute inset-x-0 bottom-0 z-20 pb-safe">
        <div className="bg-background/95 backdrop-blur-2xl rounded-t-[2.5rem] border-t border-border/40 shadow-[0_-20px_60px_rgba(0,0,0,0.15)]">
          {/* Drag handle */}
          <div className="flex justify-center pt-3 pb-1">
            <div className="w-10 h-1.5 bg-muted-foreground/20 rounded-full" />
          </div>

          <div className="px-6 pt-3 pb-6 space-y-5">
            {/* Greeting */}
            <div className="space-y-1">
              <h2 className="text-2xl font-black tracking-tighter text-foreground leading-tight">
                Hello there, {firstName}! <span aria-hidden>👋</span>
              </h2>
              <p className="text-[10px] font-black uppercase tracking-[0.25em] text-muted-foreground/70">
                Choose your mobility node
              </p>
            </div>

            {/* Service cards */}
            <div className="grid grid-cols-2 gap-3">
              {/* Cars - Active */}
              <button
                onClick={handleCars}
                className="group relative bg-card border border-border rounded-3xl p-4 text-left active:scale-[0.97] transition-all hover:border-primary/40 hover:shadow-xl hover:shadow-primary/10 overflow-hidden"
              >
                <div className="absolute -top-6 -right-6 size-24 bg-primary/5 rounded-full blur-2xl group-hover:bg-primary/10 transition-all" />
                <div className="relative h-20 mb-2 flex items-center justify-center">
                  <Image
                    src="/eatalyft-car.png"
                    alt="Cars"
                    width={130}
                    height={80}
                    className="object-contain drop-shadow-xl group-hover:scale-105 transition-transform"
                    priority
                  />
                </div>
                <div className="space-y-0.5 relative">
                  <h3 className="font-black text-base tracking-tight text-foreground">Cars</h3>
                  <p className="text-[10px] font-bold text-muted-foreground leading-tight">
                    Ride with favorite car
                  </p>
                </div>
                <div className="absolute top-3 right-3 size-6 rounded-full bg-primary/10 flex items-center justify-center">
                  <ChevronRight className="size-3.5 text-primary" />
                </div>
              </button>

              {/* Bikes - Coming Soon */}
              <button
                onClick={handleBikes}
                className="group relative bg-card border border-dashed border-border/60 rounded-3xl p-4 text-left active:scale-[0.97] transition-all overflow-hidden opacity-90"
              >
                <div className="absolute -top-6 -right-6 size-24 bg-primary/5 rounded-full blur-2xl" />
                <div className="relative h-20 mb-2 flex items-center justify-center">
                  <Bike
                    className="size-16 text-primary drop-shadow-xl"
                    strokeWidth={1.5}
                  />
                </div>
                <div className="space-y-0.5 relative">
                  <h3 className="font-black text-base tracking-tight text-muted-foreground">Bikes</h3>
                  <p className="text-[10px] font-bold text-muted-foreground/70 leading-tight">
                    Service to be added
                  </p>
                </div>
                <div className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30">
                  <span className="text-[8px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
                    Soon
                  </span>
                </div>
              </button>
            </div>

            {/* Search Bar — real Google Places Autocomplete */}
            <form onSubmit={handleSearch} className="relative">
              <div className="flex items-center gap-3 bg-card border border-border rounded-2xl h-14 px-4 shadow-sm focus-within:border-primary/40 focus-within:shadow-md transition-all">
                <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <Search className="size-4 text-primary" />
                </div>
                <Autocomplete
                  onLoad={setDestinationAutocomplete}
                  onPlaceChanged={handleDestinationSelected}
                  fields={['formatted_address', 'name', 'geometry']}
                  options={{
                    componentRestrictions: { country: 'cm' },
                  }}
                  className="flex-1"
                >
                  <input
                    type="text"
                    value={searchValue}
                    onChange={(e) => setSearchValue(e.target.value)}
                    placeholder="Where are you going?"
                    className="w-full bg-transparent border-none outline-none text-sm font-bold text-foreground placeholder:text-muted-foreground/50"
                  />
                </Autocomplete>
                {searchValue && (
                  <button
                    type="submit"
                    className="size-9 rounded-xl bg-primary text-white flex items-center justify-center active:scale-90 transition-all"
                    aria-label="Continue"
                  >
                    <ArrowRight className="size-4" />
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RideOnboardingPage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: isKeyValid ? apiKey : '',
    libraries,
  });

  if (!isKeyValid) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-8 bg-background text-center gap-4">
        <Car className="text-primary size-12" />
        <div className="space-y-1">
          <h2 className="text-xl font-black uppercase tracking-tighter">Mobility Node Restricted</h2>
          <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest max-w-[220px] leading-relaxed opacity-60">
            Geospatial authentication requires a manifest key.
          </p>
        </div>
        <Button variant="ghost" className="text-[10px] font-black uppercase tracking-widest text-primary" onClick={() => window.location.reload()}>
          Re-Initialize
        </Button>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center font-black uppercase text-primary bg-background">
        Critical Node Failure
      </div>
    );
  }
  if (!isLoaded) return <LoadingSpinner />;

  return <RideOnboardingContent />;
}
