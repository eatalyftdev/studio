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
  X
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { GoogleMap, useLoadScript, Autocomplete, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { calculateRideFare } from '@/lib/fare';
import { useBooking } from '@/hooks/use-booking';
import { useGeolocation } from '@/hooks/use-geolocation';
import { validatePromoCode } from '@/lib/promo-engine';
import { useUserNotifications } from '@/hooks/use-user-notifications';

const formSchema = z.object({
  pickupLocation: z.string().min(1, 'Pickup location is required.'),
  dropoffLocation: z.string().min(1, 'Dropoff location is required.'),
  paymentMethod: z.string(),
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

type MarkerPosition = { latitude: number; longitude: number } | null;

type WalletData = {
  balance: number;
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

  const [pickupPosition, setPickupPosition] = useState<MarkerPosition>(null);
  const [dropoffPosition, setDropoffPosition] = useState<MarkerPosition>(null);

  const mapRef = useRef<google.maps.Map | null>(null);

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);
  const { requestRide, isBooking } = useBooking();

  const form = useForm<RideFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      pickupLocation: 'Locating...',
      dropoffLocation: '',
      paymentMethod: 'wallet',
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
        if (hour < 12) {
            setGreeting('Good morning');
        } else if (hour < 18) {
            setGreeting('Good afternoon');
        } else {
            setGreeting('Good evening');
        }
    }
    
    updateTimeAndGreeting();
    const timer = setInterval(updateTimeAndGreeting, 60000);
    return () => clearInterval(timer);
  }, []);

  const hasUnread = useMemo(() => {
    return activities.some(a => a.timestamp.getTime() > lastReadTimestamp);
  }, [activities, lastReadTimestamp]);

  useEffect(() => {
    if (!isUserLoading && !user) {
        router.push('/login');
    }
  }, [isUserLoading, user, router]);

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
        provideRouteAlternatives: false,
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
  
  const baseFare = useMemo(() => {
    return calculateRideFare({
        distanceMeters: distanceInKm * 1000,
        durationMinutes: duration ? parseInt(duration) : 0,
    });
  }, [distanceInKm, duration]);

  const discount = appliedPromo ? appliedPromo.discountAmount : 0;
  const finalFare = Math.max(0, baseFare - discount);

  const onSubmit = async () => {
    const data = form.getValues();
    if (isBooking) return;
    if (!pickupPosition || !dropoffPosition) {
      toast({ variant: 'destructive', title: 'Please set a valid pickup and dropoff location.' });
      return;
    }

    if (data.paymentMethod === 'wallet' && (walletData?.balance ?? 0) < finalFare) {
        toast({
            variant: 'destructive',
            title: 'Insufficient Wallet Balance',
            description: 'Please top up your wallet or choose another payment method.',
        });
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
        const result = await validatePromoCode(
            firestore,
            promoCode,
            user.uid,
            'Rides',
            baseFare
        );

        if (result.isValid) {
            setAppliedPromo(result);
            toast({ title: "Promo Applied!", description: `You saved ₣${result.discountAmount?.toLocaleString()}` });
        } else {
            toast({ variant: 'destructive', title: "Promo Rejected", description: result.error });
        }
    } catch (error: any) {
        toast({ variant: 'destructive', title: "Validation Error", description: error.message });
    } finally {
        setIsValidatingPromo(false);
    }
  }

  const center = useMemo(() => location ? { lat: location.latitude, lng: location.longitude } : { lat: 3.8480, lng: 11.5021 }, [location]);

  const handlePickupPlaceChanged = () => {
    if (pickupAutocomplete) {
        const place = pickupAutocomplete.getPlace();
        if (place.formatted_address) {
            form.setValue('pickupLocation', place.formatted_address);
        }
        if (place.geometry?.location) {
            const latLng = {
                latitude: place.geometry.location.lat(),
                longitude: place.geometry.location.lng(),
            };
            setPickupPosition(latLng);
            panTo(latLng);
        }
    }
  }
  
  const handleDropoffPlaceChanged = () => {
      if (dropoffAutocomplete) {
          const place = dropoffAutocomplete.getPlace();
          if (place.formatted_address) {
              form.setValue('dropoffLocation', place.formatted_address);
          }
          if (place.geometry?.location) {
              const latLng = {
                  latitude: place.geometry.location.lat(),
                  longitude: place.geometry.location.lng(),
              };
              setDropoffPosition(latLng);
              panTo(latLng);
          }
      }
  }

  const handleLocateMe = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const latlng = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          };
          panTo(latlng);
          setPickupPosition(latlng);
          const geocoder = new window.google.maps.Geocoder();
          geocoder.geocode({ location: { lat: latlng.latitude, lng: latlng.longitude } }, (results, status) => {
            if (status === 'OK' && results && results[0]) {
              form.setValue('pickupLocation', results[0].formatted_address);
            }
          });
        },
        () => {
          toast({
            variant: 'destructive',
            title: 'Location Error',
            description: 'Could not retrieve your location.',
          });
        }
      );
    }
  };
  
  const handleMapClick = (e: google.maps.MapMouseEvent) => {
    if (e.latLng) {
      const latLng = {
        latitude: e.latLng.lat(),
        longitude: e.latLng.lng(),
      };
      setDropoffPosition(latLng);
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: latLng.latitude, lng: latLng.longitude }}, (results, status) => {
        if (status === "OK" && results && results[0]) {
          form.setValue("dropoffLocation", results[0].formatted_address);
        }
      });
    }
  };

  const handlePaymentMethodChange = (value: string) => {
    if (value === 'card') {
        toast({
            title: "Card Payment",
            description: "Card payments are not yet enabled. Please add your card in the wallet section.",
            variant: "default",
        });
    }
    form.setValue('paymentMethod', value);
  };

  if (isUserLoading || isWalletLoading || !user) {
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
              options={{...mapOptions, zoomControl: true}}
              onClick={handleMapClick}
          >
               {directionsResponse && (
                  <DirectionsRenderer
                      directions={directionsResponse}
                      options={{
                          suppressMarkers: true,
                          polylineOptions: {
                              strokeColor: '#f20d0d',
                              strokeOpacity: 0.8,
                              strokeWeight: 6,
                              zIndex: 50,
                          },
                      }}
                  />
                )}
                {pickupPosition && (
                    <MarkerF position={{ lat: pickupPosition.latitude, lng: pickupPosition.longitude }} title="Pickup" />
                )}
                {dropoffPosition && (
                    <MarkerF position={{ lat: dropoffPosition.latitude, lng: dropoffPosition.longitude }} title="Dropoff" />
                )}
                {location && !pickupPosition && (
                    <MarkerF
                        position={{ lat: location.latitude, lng: location.longitude }}
                        icon={{
                            url: '/user-location-marker.svg',
                            scaledSize: new window.google.maps.Size(60, 60),
                            anchor: new window.google.maps.Point(30, 30),
                        }}
                    />
                )}
          </GoogleMap>
          <div className="absolute inset-0 map-overlay-gradient pointer-events-none"></div>
      </div>
      
        <header className="absolute top-0 left-0 right-0 z-20 pt-12 px-4 pb-4">
            <div className="flex items-center justify-between p-2 rounded-full bg-[#231010]/90 backdrop-blur-md shadow-lg border border-[#683131]/30">
                <Button variant="ghost" size="icon" className="flex items-center justify-center size-10 rounded-full hover:bg-white/10 transition text-white" onClick={() => router.back()}>
                    <ArrowLeft />
                </Button>
                <div className="flex flex-col items-center">
                    <span className="text-xs font-bold text-primary tracking-widest uppercase">LyftGo</span>
                    <span className="text-xs text-white/60">{greeting}, enjoy the ride! - {currentTime}</span>
                </div>
                <Button variant="ghost" size="icon" className="flex items-center justify-center size-10 rounded-full hover:bg-white/10 transition text-white relative" asChild>
                    <Link href="/notifications">
                        <Bell />
                        {hasUnread && (
                            <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-primary rounded-full animate-pulse border border-background"></span>
                        )}
                    </Link>
                </Button>
            </div>
        </header>

        <div className="absolute top-1/2 right-4 flex flex-col gap-3 pointer-events-auto z-10">
            <Button onClick={handleLocateMe} variant="secondary" size="icon" className="w-12 h-12 rounded-full bg-surface-dark text-white shadow-lg flex items-center justify-center hover:bg-surface-dark/80 transition-colors border border-white/5">
                <LocateFixed />
            </Button>
        </div>

        {isBooking ? (
             <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/90 backdrop-blur-sm">
                <div className="w-full max-w-md flex flex-col items-center space-y-4 text-center p-4">
                    <div className="w-24 h-24 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <h2 className="text-3xl font-bold text-white mt-6">Looking for Drivers</h2>
                    <p className="text-muted-foreground">Please wait a moment while we connect you with a nearby driver.</p>
                </div>
            </div>
        ) : (
            <div className="absolute bottom-0 left-0 right-0 z-20 glass-panel rounded-t-3xl pt-2 pb-8 flex flex-col shadow-[0_-10px_40px_rgba(0,0,0,0.5)]">
                <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col">
                    <div className="px-5 py-3">
                        <div className="flex flex-col gap-3 relative">
                            <div className="absolute left-[11px] top-6 bottom-6 w-0.5 border-l-2 border-dotted border-gray-600 z-0"></div>
                            <div className="flex items-center gap-3 relative z-10">
                                <div className="size-6 rounded-full bg-primary/20 border border-primary text-primary flex items-center justify-center shrink-0"><LocateFixed className="h-3 w-3"/></div>
                                <Autocomplete
                                    onLoad={(autocomplete) => setPickupAutocomplete(autocomplete)}
                                    onPlaceChanged={handlePickupPlaceChanged}
                                    fields={['formatted_address', 'geometry']}
                                >
                                    <FormField control={form.control} name="pickupLocation" render={({ field }) => (
                                        <FormControl>
                                            <Input onFocus={() => router.push('#')} className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-xl text-white focus:outline-0 focus:ring-1 focus:ring-primary/50 border border-white/5 bg-black/40 h-12 placeholder:text-gray-500 px-4 text-sm font-medium" {...field} />
                                        </FormControl>
                                    )} />
                                </Autocomplete>
                            </div>
                            <div className="flex items-center gap-3 relative z-10">
                                <div className="size-6 rounded-full bg-white text-black flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(255,255,255,0.5)]"><MapPin className="h-4 w-4" /></div>
                                <Autocomplete
                                    onLoad={(autocomplete) => setDropoffAutocomplete(autocomplete)}
                                    onPlaceChanged={handleDropoffPlaceChanged}
                                    fields={['formatted_address', 'geometry']}
                                >
                                    <FormField control={form.control} name="dropoffLocation" render={({ field }) => (
                                        <FormControl>
                                            <Input autoFocus className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-xl text-white focus:outline-0 focus:ring-1 focus:ring-primary/50 border border-white/5 bg-surface-dark h-12 placeholder:text-gray-500 px-4 text-sm font-medium" placeholder="Where to?" {...field} />
                                        </FormControl>
                                    )} />
                                </Autocomplete>
                            </div>
                        </div>
                    </div>

                    <div className="mt-auto px-5 pb-safe">
                        <div className="flex items-center justify-between mb-4 px-1">
                            <Controller
                                name="paymentMethod"
                                control={form.control}
                                render={({ field }) => (
                                <RadioGroup onValueChange={handlePaymentMethodChange} defaultValue={field.value} className="flex items-center gap-2">
                                    {paymentMethods.map(method => (
                                        <FormItem key={method.id}>
                                            <FormControl>
                                                <RadioGroupItem value={method.id} className="sr-only" />
                                            </FormControl>
                                            <Label className={cn("flex items-center gap-2 cursor-pointer p-2 rounded-lg border-2 border-transparent", field.value === method.id && "bg-primary/10 border-primary/50")}>
                                                <method.icon className={cn("h-5 w-5", field.value === method.id ? "text-primary" : "text-white/60")} />
                                                <span className="text-sm font-medium">{method.name}</span>
                                            </Label>
                                        </FormItem>
                                    ))}
                                </RadioGroup>
                                )}
                            />
                            <Dialog>
                                <DialogTrigger asChild>
                                    <div className="flex items-center gap-2 text-primary cursor-pointer hover:underline group">
                                        <Tag className="h-4 w-4 group-hover:scale-110 transition-transform" />
                                        <span className="text-xs font-bold uppercase tracking-wide">Promo Code</span>
                                    </div>
                                </DialogTrigger>
                                <DialogContent className="max-w-[90vw] rounded-2xl">
                                    <DialogHeader>
                                        <DialogTitle className="font-bold">Eatalyft Rewards</DialogTitle>
                                        <DialogDescription className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                                            Enter a valid campaign code to unlock mobility credits.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <div className="flex flex-col gap-4 py-2">
                                        <div className="flex items-center space-x-2">
                                            <Input
                                                value={promoCode}
                                                onChange={(e) => setPromoCode(e.target.value)}
                                                placeholder="e.g. EATALYFT25"
                                                className="uppercase font-black tracking-widest h-12 rounded-xl"
                                                disabled={!!appliedPromo || isValidatingPromo}
                                            />
                                            {appliedPromo ? (
                                                <Button variant="destructive" size="icon" className="h-12 w-12 rounded-xl" onClick={() => { setAppliedPromo(null); setPromoCode(''); }}>
                                                    <X />
                                                </Button>
                                            ) : (
                                                <Button type="button" onClick={handleApplyPromo} className="h-12 px-6 rounded-xl font-bold uppercase tracking-widest text-xs" disabled={!promoCode || isValidatingPromo}>
                                                    {isValidatingPromo ? '...' : 'Apply'}
                                                </Button>
                                            )}
                                        </div>
                                        {appliedPromo && (
                                            <p className="text-xs font-bold text-green-500 uppercase tracking-widest text-center animate-in fade-in slide-in-from-top-1">
                                                Code applied: {appliedPromo.promo.name}
                                            </p>
                                        )}
                                    </div>
                                </DialogContent>
                            </Dialog>
                        </div>
                        
                        <Button type="submit" disabled={isBooking || finalFare <= 0} className="relative w-full overflow-hidden rounded-xl bg-primary py-4 group active:scale-[0.98] transition-all shadow-neon h-16">
                        <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-500 bg-gradient-to-r from-transparent via-white/20 to-transparent"></div>
                        <div className="relative flex items-center justify-between w-full px-4">
                            <span className="text-white text-lg font-bold tracking-wide">{isBooking ? 'Requesting...' : 'Confirm Ride'}</span>
                            <div className="flex items-center gap-2">
                            {appliedPromo && baseFare > 0 && <span className="text-white/70 text-lg font-bold line-through">₣{baseFare.toLocaleString()}</span>}
                            <span className="text-white text-lg font-bold tracking-tighter">
                                {finalFare > 0 ? `₣${finalFare.toLocaleString()}` : (distance ? 'Calculating...' : '...')}
                            </span>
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
  const { isLoaded, loadError } = useLoadScript({
      googleMapsApiKey: apiKey ?? '',
      libraries,
      mapIds: ['eatalyft_dark_map']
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

  return <RidePageContent />;
}
