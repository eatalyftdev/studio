'use client';

/**
 * @fileOverview Refined Horizon Mobility Terminal.
 * Optimized for maximum map visibility and streamlined interaction.
 * Redesigned with a compact, premium aesthetic and multi-theme visibility.
 */

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField } from '@/components/ui/form';
import {
  ArrowLeft,
  Wallet,
  CircleDollarSign,
  LocateFixed,
  MapPin,
  X,
  Car,
  Gem,
  SmartphoneNfc,
  Ticket,
  Route as RouteIcon,
  Clock as ClockIcon,
  Navigation
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { GoogleMap, useLoadScript, Autocomplete, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { Input } from '@/components/ui/input';
import { calculateRideFare, type RideTierConfig } from '@/lib/fare';
import { useBooking } from '@/hooks/use-booking';
import { useGeolocation } from '@/hooks/use-geolocation';
import { validatePromoAction } from '@/ai/flows/promo-flow';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import Head from 'next/head';

const formSchema = z.object({
  pickupLocation: z.string().min(1, 'Pickup node required.'),
  dropoffLocation: z.string().min(1, 'Destination node required.'),
  paymentMethod: z.enum(['wallet', 'cash', 'momo']),
  serviceClass: z.string(),
});

type RideFormValue = z.infer<typeof formSchema>;

const paymentMethods = [
    { id: 'wallet', name: 'EataPay', icon: Wallet },
    { id: 'momo', name: 'MoMo', icon: SmartphoneNfc },
    { id: 'cash', name: 'Cash', icon: CircleDollarSign },
];

const darkMapStyle = [
    { elementType: 'geometry', stylers: [{ color: '#120505' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#120505' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#d1c1c0' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#341818' }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#2a1212' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a0303' }] },
];

const lightMapStyle = [
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#f6f6f4' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#dbe9f1' }] },
];

const libraries: ('places')[] = ['places'];

function RidePageContent() {
  const { user } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { location } = useGeolocation();
  
  const [pickupAutocomplete, setPickupAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [dropoffAutocomplete, setDropoffAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  
  const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);
  const [distance, setDistance] = useState<string>('');
  const [duration, setDuration] = useState<string>('');
  
  const [promoCode, setPromoCode] = useState<string>('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const [pickupPosition, setPickupPosition] = useState<{latitude: number, longitude: number} | null>(null);
  const [dropoffPosition, setDropoffPosition] = useState<{latitude: number, longitude: number} | null>(() => {
    const dlat = searchParams?.get('dlat');
    const dlng = searchParams?.get('dlng');
    if (dlat && dlng) return { latitude: parseFloat(dlat), longitude: parseFloat(dlng) };
    return null;
  });
  const [isDark, setIsDark] = useState(false);

  const mapRef = useRef<google.maps.Map | null>(null);

  useEffect(() => {
    setIsDark((typeof window !== 'undefined' && localStorage.getItem('theme')) === 'dark');
  }, []);

  const mapOptions = useMemo(() => ({
    disableDefaultUI: true,
    zoomControl: false,
    gestureHandling: 'greedy' as const,
    clickableIcons: false,
    styles: isDark ? darkMapStyle : lightMapStyle,
  }), [isDark]);

  const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);
  const configRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/rides', 'config') : null, [firestore]);

  const { data: walletData } = useDoc<{balance: number}>(walletRef);
  const { data: rideConfig } = useDoc<{tiers: RideTierConfig[]}>(configRef);
  const { requestRide, isBooking } = useBooking();

  const form = useForm<RideFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      pickupLocation: 'Locating...',
      dropoffLocation: searchParams?.get('dropoff') || '',
      paymentMethod: 'wallet',
      serviceClass: 'lyftgo'
    },
  });

  useEffect(() => {
    if (location && window.google && form.getValues('pickupLocation') === 'Locating...') {
      const latlng = { latitude: location.latitude, longitude: location.longitude };
      setPickupPosition(latlng);
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: latlng.latitude, lng: latlng.longitude } }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          form.setValue('pickupLocation', results[0].formatted_address);
        } else {
            form.setValue('pickupLocation', 'Current Position');
        }
      });
    }
  }, [location, form]);

  const calculateRoute = React.useCallback(() => {
    if (!window.google || !pickupPosition || !dropoffPosition) {
      setDirectionsResponse(null);
      return;
    }
  
    const directionsService = new google.maps.DirectionsService();
    directionsService.route(
      {
        origin: { lat: pickupPosition.latitude, lng: pickupPosition.longitude },
        destination: { lat: dropoffPosition.latitude, lng: dropoffPosition.longitude },
        travelMode: google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === google.maps.DirectionsStatus.OK && result) {
          setDirectionsResponse(result);
          const leg = result.routes[0].legs[0];
          setDistance(leg.distance?.text ?? '');
          setDuration(leg.duration?.text ?? '');
          
          if (mapRef.current) {
              const bounds = new google.maps.LatLngBounds();
              bounds.extend({ lat: pickupPosition.latitude, lng: pickupPosition.longitude });
              bounds.extend({ lat: dropoffPosition.latitude, lng: dropoffPosition.longitude });
              mapRef.current.fitBounds(bounds, 80);
          }
        }
      }
    );
  }, [pickupPosition, dropoffPosition]);
  
  useEffect(() => {
    calculateRoute();
  }, [pickupPosition, dropoffPosition, calculateRoute]);
  
  const distanceInKm = distance ? parseFloat(distance.replace(/[^0-9.]/g, '')) : 0;
  const selectedClassId = form.watch('serviceClass');
  const selectedTier = rideConfig?.tiers.find(t => t.id === selectedClassId) || (rideConfig?.tiers?.[0]);

  const baseFare = useMemo(() => {
    if (!selectedTier || distanceInKm === 0) return 0;
    return calculateRideFare({
        distanceMeters: distanceInKm * 1000,
        durationMinutes: duration ? parseInt(duration) : 0,
        config: selectedTier,
    });
  }, [distanceInKm, duration, selectedTier]);

  const discount = appliedPromo ? appliedPromo.discountAmount : 0;
  const finalFare = Math.max(0, baseFare - discount);

  const onSubmit = async (data: RideFormValue) => {
    if (isBooking) return;
    if (!pickupPosition || !dropoffPosition) {
      toast({ variant: 'destructive', title: 'Route required' });
      return;
    }

    if (data.paymentMethod === 'wallet' && (walletData?.balance ?? 0) < finalFare) {
        toast({ variant: 'destructive', title: 'Insufficient balance' });
        return;
    }

    if (data.paymentMethod === 'momo') {
        router.push(`/checkout?type=Ride&fare=${finalFare}&pickup=${encodeURIComponent(data.pickupLocation)}&dropoff=${encodeURIComponent(data.dropoffLocation)}&lat1=${pickupPosition.latitude}&lng1=${pickupPosition.longitude}&lat2=${dropoffPosition.latitude}&lng2=${dropoffPosition.longitude}&class=${data.serviceClass}`);
        return;
    }
  
    await requestRide({
        pickupCoords: pickupPosition,
        dropoffCoords: dropoffPosition,
        pickupAddress: data.pickupLocation,
        dropoffAddress: data.dropoffLocation,
        fare: finalFare,
        distanceKm: distanceInKm,
        etaMinutes: duration ? parseInt(duration) : 0,
        paymentMethod: data.paymentMethod as 'wallet' | 'cash',
        serviceClass: selectedClassId,
        ...(appliedPromo && { 
            promoId: appliedPromo.promo.id,
            promoCode: appliedPromo.promo.code,
            discount: appliedPromo.discountAmount
        }),
    });
  };
  
  const handleApplyPromo = async () => {
    if (!promoCode || !user) return;
    if (baseFare <= 0) {
        toast({ variant: 'destructive', title: "Route nodes missing" });
        return;
    }
    setIsValidatingPromo(true);
    try {
        const result = await validatePromoAction({
            code: promoCode,
            userId: user.uid,
            serviceType: 'Rides',
            orderAmount: baseFare
        });
        if (result.isValid) {
            setAppliedPromo(result);
            toast({ title: "Promo synchronized", variant: "success" });
        } else {
            toast({ variant: 'destructive', title: (result as { error?: string }).error });
        }
    } catch (error) {
        toast({ variant: 'destructive', title: "Network latency" });
    } finally {
        setIsValidatingPromo(false);
    }
  };

  const handlePickupPlaceChanged = () => {
    if (pickupAutocomplete) {
        const place = pickupAutocomplete.getPlace();
        if (place.formatted_address) form.setValue('pickupLocation', place.formatted_address);
        if (place.geometry?.location) {
            setPickupPosition({ latitude: place.geometry.location.lat(), longitude: place.geometry.location.lng() });
        }
    }
  };
  
  const handleDropoffPlaceChanged = () => {
      if (dropoffAutocomplete) {
          const place = dropoffAutocomplete.getPlace();
          if (place.formatted_address) form.setValue('dropoffLocation', place.formatted_address);
          if (place.geometry?.location) {
              setDropoffPosition({ latitude: place.geometry.location.lat(), longitude: place.geometry.location.lng() });
          }
      }
  };

  return (
    <div className="bg-background text-on-surface font-body overflow-hidden h-screen w-full relative">
        <Head>
            <title>EATALYFT | Horizon Terminal</title>
            <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0" />
        </Head>

        {/* Minimal Floating Back Button */}
        <div className="fixed top-0 left-0 z-50 pointer-events-none pt-safe px-4 pb-2 mt-2">
            <button
                onClick={() => router.back()}
                className="pointer-events-auto w-10 h-10 flex items-center justify-center bg-background/80 dark:bg-surface/80 backdrop-blur-md rounded-2xl border border-white/10 shadow-xl text-on-surface hover:text-primary active:scale-95 transition-all"
                aria-label="Back"
            >
                <ArrowLeft size={20} />
            </button>
        </div>

        {/* Seamless Map Canvas */}
        <div className="fixed inset-0 z-0">
            <div className="absolute inset-0 bg-gradient-to-b from-background/20 via-transparent to-background/20 z-10 pointer-events-none"></div>
            <GoogleMap
                onLoad={(map) => { mapRef.current = map; }}
                mapContainerStyle={{ width: '100%', height: '100%' }}
                center={pickupPosition ? { lat: pickupPosition.latitude, lng: pickupPosition.longitude } : { lat: 4.04, lng: 9.7 }}
                zoom={14}
                options={mapOptions}
            >
                {directionsResponse && (
                    <DirectionsRenderer
                        directions={directionsResponse}
                        options={{
                            suppressMarkers: true,
                            polylineOptions: { strokeColor: '#f20d0d', strokeOpacity: 0.85, strokeWeight: 5, zIndex: 50 },
                        }}
                    />
                )}
                {pickupPosition && typeof window !== 'undefined' && window.google && (
                    <MarkerF
                        position={{ lat: pickupPosition.latitude, lng: pickupPosition.longitude }}
                        icon={{ url: '/user-location-marker.svg', scaledSize: new window.google.maps.Size(36, 36) }}
                    />
                )}
                {dropoffPosition && typeof window !== 'undefined' && window.google && (
                    <MarkerF
                        position={{ lat: dropoffPosition.latitude, lng: dropoffPosition.longitude }}
                        icon={{ url: '/home-pin.svg', scaledSize: new window.google.maps.Size(36, 36) }}
                    />
                )}
            </GoogleMap>
        </div>

        {/* Tactical Interface Shell */}
        <main className="relative z-30 flex flex-col h-full max-w-sm mx-auto pointer-events-none p-4 justify-between">
            {/* Input Node Card */}
            <div className="bg-background/90 dark:bg-surface/90 backdrop-blur-xl rounded-[2rem] p-4 border border-white/5 shadow-2xl mt-16 pointer-events-auto">
                <Form {...form}>
                    <form className="relative flex flex-col gap-3">
                        <div className="absolute left-6 top-8 bottom-8 w-px bg-gradient-to-b from-white/20 via-primary/40 to-primary/20"></div>
                        
                        <div className="flex items-center gap-3 bg-surface-container-low p-2.5 rounded-xl border border-white/5">
                            <LocateFixed className="text-primary size-4 shrink-0" />
                            <Autocomplete onLoad={setPickupAutocomplete} onPlaceChanged={handlePickupPlaceChanged} fields={['formatted_address', 'geometry']}>
                                <FormField control={form.control} name="pickupLocation" render={({ field }) => (
                                    <FormControl><Input className="bg-transparent border-none p-0 h-auto text-[13px] font-bold focus-visible:ring-0 w-full text-black dark:text-white" {...field} /></FormControl>
                                )} />
                            </Autocomplete>
                        </div>

                        <div className="flex items-center gap-3 bg-surface-container-highest/30 p-2.5 rounded-xl border border-primary/10 shadow-inner">
                            <MapPin className="text-primary size-4 shrink-0" />
                            <Autocomplete onLoad={setDropoffAutocomplete} onPlaceChanged={handleDropoffPlaceChanged} fields={['formatted_address', 'geometry']}>
                                <FormField control={form.control} name="dropoffLocation" render={({ field }) => (
                                    <FormControl><Input className="bg-transparent border-none p-0 h-auto text-[13px] font-bold focus-visible:ring-0 w-full text-black dark:text-white placeholder:text-black/30 dark:placeholder:text-white/20" placeholder="Set destination node..." {...field} /></FormControl>
                                )} />
                            </Autocomplete>
                            {form.watch('dropoffLocation') && (
                                <button type="button" onClick={() => { form.setValue('dropoffLocation', ''); setDropoffPosition(null); }} className="text-on-surface/30 hover:text-primary transition-colors">
                                    <X size={14} />
                                </button>
                            )}
                        </div>
                    </form>
                </Form>
            </div>

            {/* Selection Engine Container */}
            <section className="pointer-events-auto mb-4">
                <div className="bg-background/95 dark:bg-[#0a0303]/95 backdrop-blur-2xl rounded-[2.5rem] p-5 border border-white/5 shadow-[0_0_50px_rgba(0,0,0,0.4)]">
                    <div className="w-8 h-1 bg-white/10 rounded-full mx-auto mb-4"></div>

                    {/* Route + Fare summary — appears once both nodes selected */}
                    {distance && duration ? (
                        <div className="mb-4 grid grid-cols-3 gap-2">
                            <div className="bg-surface-container-low rounded-2xl p-3 border border-white/5 flex flex-col items-start">
                                <div className="flex items-center gap-1.5 mb-1">
                                    <RouteIcon className="size-3 text-primary" />
                                    <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">Distance</span>
                                </div>
                                <span className="text-sm font-black tracking-tighter text-black dark:text-white">{distance}</span>
                            </div>
                            <div className="bg-surface-container-low rounded-2xl p-3 border border-white/5 flex flex-col items-start">
                                <div className="flex items-center gap-1.5 mb-1">
                                    <ClockIcon className="size-3 text-primary" />
                                    <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">ETA</span>
                                </div>
                                <span className="text-sm font-black tracking-tighter text-black dark:text-white">{duration}</span>
                            </div>
                            <div className="bg-primary/10 rounded-2xl p-3 border border-primary/30 flex flex-col items-start">
                                <span className="text-[8px] font-black uppercase tracking-widest text-primary/70 mb-1">Fare</span>
                                <span className="text-sm font-black tracking-tighter text-primary">₣{finalFare.toLocaleString()}</span>
                            </div>
                        </div>
                    ) : (
                        <div className="mb-4 bg-surface-container-low rounded-2xl p-3 border border-white/5 text-center">
                            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/70">
                                Set destination to compute fare
                            </span>
                        </div>
                    )}

                    {/* Compact Stream of Service Nodes */}
                    <div className="flex gap-3 overflow-x-auto pb-4 no-scrollbar snap-x">
                        {rideConfig?.tiers?.map((tier) => {
                            const tierFare = calculateRideFare({ distanceMeters: distanceInKm * 1000, durationMinutes: parseInt(duration) || 0, config: tier });
                            const isActive = selectedClassId === tier.id;
                            
                            return (
                                <div 
                                    key={tier.id}
                                    onClick={() => form.setValue('serviceClass', tier.id)}
                                    className={cn(
                                        "min-w-[100px] aspect-[5/4] relative rounded-2xl p-3 transition-all duration-300 snap-center flex flex-col justify-between overflow-hidden cursor-pointer active:scale-95",
                                        isActive 
                                            ? "bg-surface-container-highest/50 border border-primary/40 shadow-xl opacity-100" 
                                            : "bg-surface-container-low border border-white/5 opacity-60 hover:opacity-100"
                                    )}
                                >
                                    {isActive && <div className="absolute top-0 right-0 w-12 h-12 bg-primary/10 blur-xl rounded-full"></div>}
                                    <div className={cn(
                                        "w-8 h-8 rounded-lg flex items-center justify-center transition-colors",
                                        isActive ? "bg-primary text-white" : "bg-white/5 text-on-surface/70"
                                    )}>
                                        {tier.id === 'premium' ? <Gem size={16} /> : <Car size={16} />}
                                    </div>
                                    <div className="mt-auto">
                                        <h3 className="font-black text-[11px] uppercase tracking-tighter text-black dark:text-white">{tier.name}</h3>
                                        <span className={cn("text-sm font-black mt-0.5 block", isActive ? "text-primary" : "text-black/70 dark:text-white/70")}>
                                            ₣{tierFare.toLocaleString()}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Integrated Promo Logic */}
                    <div className="flex items-center gap-2 mb-4 bg-surface-container-low p-2 rounded-2xl border border-white/5 group focus-within:border-primary/30 transition-all">
                        <Ticket className={cn("size-4 shrink-0 transition-colors", appliedPromo ? "text-primary" : "text-on-surface/30")} />
                        <Input 
                            className="bg-transparent border-none p-0 h-6 text-[10px] font-black uppercase tracking-widest focus-visible:ring-0 text-black dark:text-white placeholder:text-black/20 dark:placeholder:text-white/10" 
                            placeholder={appliedPromo ? `NODE SYNCED: -₣${appliedPromo.discountAmount}` : "INPUT VOUCHER CODE"} 
                            value={promoCode} 
                            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                        />
                        {promoCode && !appliedPromo && (
                           <button onClick={handleApplyPromo} disabled={isValidatingPromo} className="text-[10px] font-bold text-primary px-3 py-1 rounded-lg bg-primary/10 active:scale-90 transition-all">
                               APPLY
                           </button>
                        )}
                        {appliedPromo && (
                            <button onClick={() => { setAppliedPromo(null); setPromoCode(''); }} className="text-on-surface/30">
                                <X size={12} />
                            </button>
                        )}
                    </div>

                    {/* Final Deployment Vector */}
                    <div className="flex gap-2.5">
                        <Button 
                            onClick={form.handleSubmit(onSubmit)} 
                            disabled={isBooking || finalFare <= 0}
                            className="flex-1 h-12 bg-primary text-white font-black uppercase tracking-widest text-xs rounded-2xl shadow-lg shadow-primary/20 active:scale-95 transition-all"
                        >
                            {isBooking ? "SYNCHRONIZING..." : `Initialize Node ${finalFare > 0 ? `(₣${finalFare.toLocaleString()})` : ''}`}
                        </Button>
                        <Dialog>
                            <DialogTrigger asChild>
                                <button className="w-12 h-12 flex items-center justify-center bg-surface-container-highest rounded-2xl border border-white/5 active:scale-90 transition-all shadow-lg">
                                    <SmartphoneNfc size={20} className="text-black dark:text-white" />
                                </button>
                            </DialogTrigger>
                            <DialogContent className="max-w-[280px] rounded-[2rem] p-6 border-white/5 shadow-2xl bg-background/95 backdrop-blur-xl">
                                <DialogHeader><DialogTitle className="font-headline font-black uppercase tracking-tighter text-lg text-primary text-center">Settlement</DialogTitle></DialogHeader>
                                <div className="grid gap-2 mt-5">
                                    {paymentMethods.map(method => (
                                        <button
                                            key={method.id}
                                            onClick={() => form.setValue('paymentMethod', method.id as any)}
                                            className={cn(
                                                "flex items-center gap-3 p-3.5 rounded-xl border transition-all active:scale-95",
                                                form.watch('paymentMethod') === method.id ? "bg-primary/10 border-primary/30 text-primary" : "bg-surface-container/30 border-white/5 text-black dark:text-white/60"
                                            )}
                                        >
                                            <method.icon className="size-4" />
                                            <span className="text-[11px] font-black uppercase tracking-widest">{method.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </DialogContent>
                        </Dialog>
                    </div>
                </div>
            </section>
        </main>
        
        {/* Environment Glow Aura */}
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full h-24 bg-gradient-to-t from-primary/5 to-transparent pointer-events-none z-40"></div>
    </div>
  );
}

export default function RidePage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';
  
  const { isLoaded, loadError } = useLoadScript({ 
    googleMapsApiKey: isKeyValid ? apiKey : '', 
    libraries,
  });

  if (!isKeyValid) {
      return (
          <div className="flex min-h-screen flex-col items-center justify-center p-8 bg-background text-center gap-4">
              <Navigation className="text-primary size-12" />
              <div className="space-y-1">
                  <h2 className="text-xl font-black uppercase tracking-tighter">Node Restricted</h2>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest max-w-[200px] leading-relaxed opacity-60">
                      Geospatial authentication requires a manifest key.
                  </p>
              </div>
              <Button variant="ghost" className="text-[10px] font-black uppercase tracking-widest text-primary" onClick={() => window.location.reload()}>RE-INITIALIZE</Button>
          </div>
      );
  }

  if (loadError) return <div className="flex min-h-screen items-center justify-center font-black uppercase text-primary bg-background">Critical Node Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;
  
  return (
    <Suspense fallback={<LoadingSpinner />}>
        <RidePageContent />
    </Suspense>
  );
}
