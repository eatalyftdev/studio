'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem } from '@/components/ui/form';
import {
  ArrowLeft,
  Bell,
  Wallet,
  CreditCard,
  CircleDollarSign,
  ArrowRight,
  LocateFixed,
  MapPin,
  Tag,
  X,
  Car,
  Gem
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { GoogleMap, useLoadScript, Autocomplete, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { calculateRideFare, type RideTierConfig } from '@/lib/fare';
import { useBooking } from '@/hooks/use-booking';
import { useGeolocation } from '@/hooks/use-geolocation';
import { validatePromoCode } from '@/lib/promo-engine';
import { useUserNotifications } from '@/hooks/use-user-notifications';

const formSchema = z.object({
  pickupLocation: z.string().min(1, 'Pickup location is required.'),
  dropoffLocation: z.string().min(1, 'Dropoff location is required.'),
  paymentMethod: z.string(),
  serviceClass: z.string(),
});

type RideFormValue = z.infer<typeof formSchema>;

const paymentMethods = [
    { id: 'wallet', name: 'Wallet', icon: Wallet },
    { id: 'card', name: 'Card', icon: CreditCard },
    { id: 'cash', name: 'Cash', icon: CircleDollarSign },
];

const mapOptions: google.maps.MapOptions = {
    disableDefaultUI: true,
    zoomControl: true,
    mapId: 'eatalyft_dark_map',
};

const libraries: ('places')[] = ['places'];

function RidePageContent() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const [currentTime, setCurrentTime] = useState('');
  const [greeting, setGreeting] = useState('Good evening');
  const { location } = useGeolocation();
  const { activities } = useUserNotifications(user?.uid);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);
  
  const [pickupAutocomplete, setPickupAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [dropoffAutocomplete, setDropoffAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  
  const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);
  const [distance, setDistance] = useState<string>('');
  const [duration, setDuration] = useState<string>('');
  
  const [promoCode, setPromoCode] = useState<string>('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const [pickupPosition, setPickupPosition] = useState<{latitude: number, longitude: number} | null>(null);
  const [dropoffPosition, setDropoffPosition] = useState<{latitude: number, longitude: number} | null>(null);

  const mapRef = useRef<google.maps.Map | null>(null);

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const configRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/rides', 'config');
  }, [firestore]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<{balance: number}>(walletRef);
  const { data: rideConfig, isLoading: isConfigLoading } = useDoc<{tiers: RideTierConfig[]}>(configRef);
  const { requestRide, isBooking } = useBooking();

  const form = useForm<RideFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      pickupLocation: 'Locating...',
      dropoffLocation: '',
      paymentMethod: 'wallet',
      serviceClass: 'lyftgo'
    },
  });

  const onMapLoad = React.useCallback((map: google.maps.Map) => {
    mapRef.current = map;
  }, []);

  const panTo = React.useCallback(({ latitude, longitude }: { latitude: number; longitude: number }) => {
    mapRef.current?.panTo({ lat: latitude, lng: longitude });
    mapRef.current?.setZoom(15);
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem('user_last_read_notif') || '0';
    setLastReadTimestamp(parseInt(stored));

    const updateTimeAndGreeting = () => {
        const now = new Date();
        const hour = now.getHours();
        setCurrentTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        if (hour < 12) setGreeting('Good morning');
        else if (hour < 18) setGreeting('Good afternoon');
        else setGreeting('Good evening');
    }
    
    updateTimeAndGreeting();
    const timer = setInterval(updateTimeAndGreeting, 60000);
    return () => clearInterval(timer);
  }, []);

  const hasUnread = useMemo(() => {
    return activities.some(a => a.timestamp.getTime() > lastReadTimestamp);
  }, [activities, lastReadTimestamp]);

  useEffect(() => {
    if (location && window.google && form.getValues('pickupLocation') === 'Locating...') {
      const latlng = { latitude: location.latitude, longitude: location.longitude };
      setPickupPosition(latlng);
      panTo(latlng);
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: latlng.latitude, lng: latlng.longitude } }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          form.setValue('pickupLocation', results[0].formatted_address);
        } else {
            form.setValue('pickupLocation', 'Current Location');
        }
      });
    }
  }, [location, form, panTo]);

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
        }
      }
    );
  }, [pickupPosition, dropoffPosition]);
  
  useEffect(() => {
    calculateRoute();
  }, [pickupPosition, dropoffPosition, calculateRoute]);
  
  const distanceInKm = distance ? parseFloat(distance.replace(/[^0-9.]/g, '')) : 0;
  
  const selectedClassId = form.watch('serviceClass');
  const selectedTier = rideConfig?.tiers.find(t => t.id === selectedClassId) || (rideConfig?.tiers[0]);

  const baseFare = useMemo(() => {
    return calculateRideFare({
        distanceMeters: distanceInKm * 1000,
        durationMinutes: duration ? parseInt(duration) : 0,
        config: selectedTier,
    });
  }, [distanceInKm, duration, selectedTier]);

  const discount = appliedPromo ? appliedPromo.discountAmount : 0;
  const finalFare = Math.max(0, baseFare - discount);

  const onSubmit = async () => {
    const data = form.getValues();
    if (isBooking) return;
    if (!pickupPosition || !dropoffPosition) {
      toast({ variant: 'destructive', title: 'Route invalid' });
      return;
    }

    if (data.paymentMethod === 'wallet' && (walletData?.balance ?? 0) < finalFare) {
        toast({ variant: 'destructive', title: 'Insufficient Balance' });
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
        paymentMethod: data.paymentMethod,
        serviceClass: selectedClassId,
        ...(appliedPromo && { 
            promoId: appliedPromo.promo.id,
            promoCode: appliedPromo.promo.code,
            discount: appliedPromo.discountAmount
        }),
    });
  };
  
  const handleApplyPromo = async () => {
    if (!promoCode || !firestore || !user) return;
    setIsValidatingPromo(true);
    try {
        const result = await validatePromoCode(firestore, promoCode, user.uid, 'Rides', baseFare);
        if (result.isValid) {
            setAppliedPromo(result);
            toast({ title: "Promo Applied!" });
        } else {
            toast({ variant: 'destructive', title: "Promo Rejected", description: result.error });
        }
    } catch (error: any) {
        toast({ variant: 'destructive', title: "Validation Error" });
    } finally {
        setIsValidatingPromo(false);
    }
  }

  const center = useMemo(() => location ? { lat: location.latitude, lng: location.longitude } : { lat: 3.8480, lng: 11.5021 }, [location]);

  const handlePickupPlaceChanged = () => {
    if (pickupAutocomplete) {
        const place = pickupAutocomplete.getPlace();
        if (place.formatted_address) form.setValue('pickupLocation', place.formatted_address);
        if (place.geometry?.location) {
            const latLng = { latitude: place.geometry.location.lat(), longitude: place.geometry.location.lng() };
            setPickupPosition(latLng);
            panTo(latLng);
        }
    }
  }
  
  const handleDropoffPlaceChanged = () => {
      if (dropoffAutocomplete) {
          const place = dropoffAutocomplete.getPlace();
          if (place.formatted_address) form.setValue('dropoffLocation', place.formatted_address);
          if (place.geometry?.location) {
              const latLng = { latitude: place.geometry.location.lat(), longitude: place.geometry.location.lng() };
              setDropoffPosition(latLng);
              panTo(latLng);
          }
      }
  }

  if (isUserLoading || isWalletLoading || isConfigLoading || !user) {
    return <LoadingSpinner />;
  }

  return (
    <div className="relative h-screen w-full max-w-md mx-auto overflow-hidden bg-background-dark text-white font-display">
      <div className="absolute inset-0 z-0">
           <GoogleMap
              onLoad={onMapLoad}
              mapContainerStyle={{ width: '100%', height: '100%' }}
              center={center}
              zoom={14}
              options={mapOptions}
          >
               {directionsResponse && (
                  <DirectionsRenderer
                      directions={directionsResponse}
                      options={{
                          suppressMarkers: true,
                          polylineOptions: { strokeColor: '#f20d0d', strokeOpacity: 0.8, strokeWeight: 6, zIndex: 50 },
                      }}
                  />
                )}
                {pickupPosition && <MarkerF position={{ lat: pickupPosition.latitude, lng: pickupPosition.longitude }} title="Pickup" />}
                {dropoffPosition && <MarkerF position={{ lat: dropoffPosition.latitude, lng: dropoffPosition.longitude }} title="Dropoff" />}
          </GoogleMap>
          <div className="absolute inset-0 map-overlay-gradient pointer-events-none"></div>
      </div>
      
        <header className="absolute top-0 left-0 right-0 z-20 pt-12 px-4 pb-4">
            <div className="flex items-center justify-between p-2 rounded-full bg-[#231010]/90 backdrop-blur-md shadow-lg border border-[#683131]/30">
                <Button variant="ghost" size="icon" className="flex items-center justify-center size-10 rounded-full hover:bg-white/10 transition text-white" onClick={() => router.back()}>
                    <ArrowLeft />
                </Button>
                <div className="flex flex-col items-center">
                    <span className="text-xs font-bold text-primary tracking-widest uppercase">EATALYFT RIDE</span>
                    <span className="text-[10px] text-white/60 uppercase">{currentTime}</span>
                </div>
                <Button variant="ghost" size="icon" className="flex items-center justify-center size-10 rounded-full hover:bg-white/10 transition text-white relative" asChild>
                    <Link href="/notifications">
                        <Bell />
                        {hasUnread && <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-primary rounded-full animate-pulse"></span>}
                    </Link>
                </Button>
            </div>
        </header>

        {isBooking ? (
             <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/90 backdrop-blur-sm">
                <div className="w-full max-w-md flex flex-col items-center space-y-4 text-center p-4">
                    <div className="w-24 h-24 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <h2 className="text-3xl font-bold text-white mt-6 uppercase tracking-tighter">Connecting Pilot</h2>
                    <p className="text-muted-foreground uppercase text-[10px] font-bold tracking-widest">Scanning Horizon Nodes...</p>
                </div>
            </div>
        ) : (
            <div className="absolute bottom-0 left-0 right-0 z-20 glass-panel rounded-t-3xl pt-2 pb-8 flex flex-col shadow-[0_-10px_40px_rgba(0,0,0,0.5)] border-t border-white/5">
                <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col">
                    <div className="px-5 py-3">
                        <div className="flex flex-col gap-3 relative">
                            <div className="absolute left-[11px] top-6 bottom-6 w-0.5 border-l-2 border-dotted border-gray-600 z-0"></div>
                            <div className="flex items-center gap-3 relative z-10">
                                <div className="size-6 rounded-full bg-primary/20 border border-primary text-primary flex items-center justify-center shrink-0"><LocateFixed className="h-3 w-3"/></div>
                                <Autocomplete onLoad={setPickupAutocomplete} onPlaceChanged={handlePickupPlaceChanged} fields={['formatted_address', 'geometry']}>
                                    <FormField control={form.control} name="pickupLocation" render={({ field }) => (
                                        <FormControl><Input className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-xl text-white focus:outline-0 focus:ring-1 focus:ring-primary/50 border border-white/5 bg-black/40 h-12 placeholder:text-gray-500 px-4 text-sm font-medium" {...field} /></FormControl>
                                    )} />
                                </Autocomplete>
                            </div>
                            <div className="flex items-center gap-3 relative z-10">
                                <div className="size-6 rounded-full bg-white text-black flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(255,255,255,0.5)]"><MapPin className="h-4 w-4" /></div>
                                <Autocomplete onLoad={setDropoffAutocomplete} onPlaceChanged={handleDropoffPlaceChanged} fields={['formatted_address', 'geometry']}>
                                    <FormField control={form.control} name="dropoffLocation" render={({ field }) => (
                                        <FormControl><Input className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-xl text-white focus:outline-0 focus:ring-1 focus:ring-primary/50 border border-white/5 bg-surface-dark h-12 placeholder:text-gray-500 px-4 text-sm font-medium" placeholder="Where to?" {...field} /></FormControl>
                                    )} />
                                </Autocomplete>
                            </div>
                        </div>
                    </div>

                    <div className="px-5 py-4">
                        <FormField
                            control={form.control}
                            name="serviceClass"
                            render={({ field }) => (
                                <RadioGroup onValueChange={field.onChange} value={field.value} className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                                    {rideConfig?.tiers.map(tier => (
                                        <Label key={tier.id} className={cn(
                                            "min-w-[140px] flex flex-col items-start p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden group",
                                            field.value === tier.id ? "bg-primary border-primary shadow-xl shadow-primary/20" : "bg-card border-border/50 opacity-70"
                                        )}>
                                            <RadioGroupItem value={tier.id} className="sr-only" />
                                            <div className={cn("size-9 rounded-xl flex items-center justify-center mb-4", field.value === tier.id ? "bg-white/20" : "bg-secondary")}>
                                                {tier.id === 'premium' ? <Gem className="size-5" /> : <Car className="size-5" />}
                                            </div>
                                            <span className={cn("text-[10px] font-black uppercase tracking-widest", field.value === tier.id ? "text-white" : "text-muted-foreground")}>{tier.name}</span>
                                            <div className="flex flex-col mt-1">
                                                <span className={cn("text-base font-black tracking-tighter", field.value === tier.id ? "text-white" : "text-foreground")}>
                                                    ₣{calculateRideFare({ distanceMeters: distanceInKm * 1000, durationMinutes: duration ? parseInt(duration) : 0, config: tier }).toLocaleString()}
                                                </span>
                                            </div>
                                        </Label>
                                    ))}
                                </RadioGroup>
                            )}
                        />
                    </div>

                    <div className="mt-auto px-5">
                        <div className="flex items-center justify-between mb-4">
                            <Controller
                                name="paymentMethod"
                                control={form.control}
                                render={({ field }) => (
                                <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex items-center gap-2">
                                    {paymentMethods.map(method => (
                                        <FormItem key={method.id}>
                                            <FormControl><RadioGroupItem value={method.id} className="sr-only" /></FormControl>
                                            <Label className={cn("flex items-center gap-2 cursor-pointer p-2 rounded-lg border-2 border-transparent transition-all", field.value === method.id && "bg-primary/10 border-primary/50")}>
                                                <method.icon className={cn("h-4 w-4", field.value === method.id ? "text-primary" : "text-white/60")} />
                                                <span className="text-[10px] font-black uppercase tracking-widest">{method.name}</span>
                                            </Label>
                                        </FormItem>
                                    ))}
                                </RadioGroup>
                                )}
                            />
                            <div className="flex items-center gap-2 text-primary cursor-pointer group" onClick={() => handleApplyPromo()}>
                                <Tag className="h-4 w-4 group-hover:scale-110 transition-transform" />
                                <span className="text-[10px] font-black uppercase tracking-widest">Promo</span>
                            </div>
                        </div>
                        
                        <Button type="submit" disabled={isBooking || finalFare <= 0} className="relative w-full overflow-hidden rounded-2xl bg-primary py-4 group active:scale-[0.98] transition-all shadow-neon h-16">
                            <div className="relative flex items-center justify-between w-full px-4">
                                <span className="text-white text-sm font-black uppercase tracking-[0.2em]">{isBooking ? 'LOCKING HUB...' : 'CONFIRM PILOT'}</span>
                                <div className="flex items-center gap-3">
                                    <span className="text-white text-xl font-black tracking-tighter">₣{finalFare.toLocaleString()}</span>
                                    <ArrowRight className="group-hover:translate-x-1 transition-transform" />
                                </div>
                            </div>
                        </Button>
                    </div>
                </form>
                </Form>
            </div>
        )}
    </div>
  );
}

export default function RidePage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const { isLoaded, loadError } = useLoadScript({ googleMapsApiKey: apiKey ?? '', libraries, mapIds: ['eatalyft_dark_map'] });
  if (loadError) return <div className="flex min-h-screen items-center justify-center">Error loading maps.</div>;
  if (!isLoaded) return <LoadingSpinner />;
  return <RidePageContent />;
}
