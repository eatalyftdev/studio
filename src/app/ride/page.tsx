
'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem } from '@/components/ui/form';
import {
  ArrowLeft,
  User as UserIcon,
  Locate,
  MapPin,
  CheckCircle,
  Wallet,
  CreditCard,
  CircleDollarSign,
  ArrowRight,
  Car,
  Truck,
  Gem,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { GoogleMap, useLoadScript, Autocomplete, DirectionsRenderer } from '@react-google-maps/api';
import { Label } from '@/components/ui/label';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useGeolocation } from '@/hooks/use-geolocation';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import Image from 'next/image';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';


const formSchema = z.object({
  pickupLocation: z.string().min(1, 'Pickup location is required.'),
  dropoffLocation: z.string().min(1, 'Dropoff location is required.'),
  rideClass: z.string(),
  paymentMethod: z.string(),
  bookingTime: z.string().default('now'),
});

type RideFormValue = z.infer<typeof formSchema>;

const rideClasses = [
    { id: 'eata-x', name: 'Speedster', pricePerKm: 600, icon: Car, imageId: 'vehicle-speedster', seats: '1 seat' },
    { id: 'eata-eco', name: 'Eco-Pod', pricePerKm: 400, icon: Car, imageId: 'vehicle-ecopod', seats: '4 seats' },
    { id: 'eata-van', name: 'Cargo', pricePerKm: 800, icon: Truck, imageId: 'vehicle-cargo', seats: 'Large' },
    { id: 'eata-luxe', name: 'Luxe', pricePerKm: 1200, icon: Gem, imageId: 'vehicle-premium', seats: '4 seats' },
];

const paymentMethods = [
    { id: 'wallet', name: 'Wallet', icon: Wallet },
    { id: 'card', name: 'Card', icon: CreditCard },
    { id: 'cash', name: 'Cash', icon: CircleDollarSign },
]

const mapOptions: google.maps.MapOptions = {
    disableDefaultUI: true,
    zoomControl: false,
    mapId: 'eatalyft_dark_map',
    styles: [ 
        { elementType: "geometry", stylers: [{ color: "#1a1a1a" }] },
        { elementType: "labels.text.stroke", stylers: [{ color: "#1a1a1a" }] },
        { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
        { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
        { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
        { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#263c3f" }] },
        { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#6b9a76" }] },
        { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
        { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212a37" }] },
        { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#9ca5b3" }] },
        { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#746855" }] },
        { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#1f2835" }] },
        { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#f3d19c" }] },
        { featureType: "transit", elementType: "geometry", stylers: [{ color: "#2f3948" }] },
        { featureType: "transit.station", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
        { featureType: "water", elementType: "geometry", stylers: [{ color: "#17263c" }] },
        { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#515c6d" }] },
        { featureType: "water", elementType: "labels.text.stroke", stylers: [{ color: "#17263c" }] },
    ]
};

function RidePageContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { location } = useGeolocation();
  const [loading, setLoading] = useState(false);
  const [bookingTime, setBookingTime] = useState('now');
  
  const [pickupAutocomplete, setPickupAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [dropoffAutocomplete, setDropoffAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  
  const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);
  const [distance, setDistance] = useState<string>('');
  const [duration, setDuration] = useState<string>('');

  const [sliderValue, setSliderValue] = useState(0);
  const sliderContainerRef = useRef<HTMLDivElement>(null);

  const pickupInputRef = useRef<HTMLInputElement>(null);
  const dropoffInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<RideFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      pickupLocation: '',
      dropoffLocation: '',
      rideClass: 'eata-x',
      paymentMethod: 'wallet',
      bookingTime: 'now',
    },
  });

  useEffect(() => {
    if (!isUserLoading && !user) {
        router.push('/login');
    }
  }, [isUserLoading, user, router]);

  useEffect(() => {
    if (location && window.google && !form.getValues('pickupLocation')) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          form.setValue('pickupLocation', results[0].formatted_address);
        }
      });
    }
  }, [location, form]);

  const selectedRideClassId = form.watch('rideClass');
  const pickupValue = form.watch('pickupLocation');
  const dropoffValue = form.watch('dropoffLocation');

  const calculateRoute = async () => {
    if (!pickupValue || !dropoffValue || !window.google) {
      return;
    }
    const directionsService = new window.google.maps.DirectionsService();
    directionsService.route(
      {
        origin: pickupValue,
        destination: dropoffValue,
        travelMode: window.google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === 'OK' && result) {
          setDirectionsResponse(result);
          const route = result.routes[0].legs[0];
          setDistance(route.distance?.text || '');
          setDuration(route.duration?.text || '');
        } else {
          console.error(`Directions request failed due to ${status}`);
          toast({ variant: 'destructive', title: 'Could not calculate route.' });
        }
      }
    );
  };
  
  useEffect(() => {
    if (pickupValue && dropoffValue) {
      calculateRoute();
    }
  }, [pickupValue, dropoffValue]);
    
  const handleSliderChange = (value: number[]) => {
    setSliderValue(value[0]);
    if (value[0] >= 95) { // Threshold for confirming
        onSubmit();
    }
  };

  const handleSliderRelease = () => {
    if (sliderValue < 95) {
        setSliderValue(0);
    }
  };


  const onSubmit = async () => {
    const data = form.getValues();
    if(loading) return;
    setLoading(true);

    const selectedRide = rideClasses.find(rc => rc.id === data.rideClass);
    if (!selectedRide || !distance) {
        toast({ variant: 'destructive', title: 'Please select a ride and ensure locations are valid.' });
        setLoading(false);
        return;
    }

    if (!firestore || !user) {
      toast({ variant: 'destructive', title: 'Authentication error.' });
      setLoading(false);
      return;
    }

    const distanceInKm = parseFloat(distance.replace(/[^\\d.]/g, ''));
    const fare = Math.round(selectedRide.pricePerKm * distanceInKm);
    
    const chatRef = doc(collection(firestore, 'chats'));
    const chatData = {
        id: chatRef.id,
        participants: {
            [user.uid]: {
                name: user.displayName || 'User',
                avatarUrl: user.photoURL || '',
            },
        },
        lastMessage: null,
    };
    await setDoc(chatRef, chatData);

    const ridesCollectionRef = collection(firestore, 'users', user.uid, 'rides');
    const newRideRef = doc(ridesCollectionRef);

    const rideData = {
      id: newRideRef.id,
      userId: user.uid,
      driverId: null,
      pickupLocation: data.pickupLocation,
      dropoffLocation: data.dropoffLocation,
      fare: fare,
      distance: distanceInKm,
      duration: duration ? parseInt(duration) : 0,
      status: 'requested',
      rideClass: data.rideClass,
      paymentMethod: data.paymentMethod,
      createdAt: serverTimestamp(),
      chatId: chatRef.id,
    };

    await addDocumentNonBlocking(newRideRef, rideData);

    toast({
      title: 'Ride Requested!',
      description: 'We are looking for a driver for you.',
    });

    setLoading(false);
    router.push(`/ride/${newRideRef.id}`); 
  };
  
  const selectedRide = rideClasses.find(rc => rc.id === selectedRideClassId);
  const center = useMemo(() => location ? { lat: location.latitude, lng: location.longitude } : { lat: 3.8480, lng: 11.5021 }, [location]);

  const autocompleteBounds = useMemo(() => {
    if (!location || !window.google) return undefined;
    const center = new window.google.maps.LatLng(location.latitude, location.longitude);
    return new window.google.maps.Circle({ center, radius: 10000 }).getBounds(); // 10km radius
  }, [location]);

  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }
  
  const mapBgImage = PlaceHolderImages.find(p => p.id === 'map-background');

  return (
    <div className="relative flex h-screen w-full flex-col group/design-root">
        <div className="absolute inset-0 z-0 bg-black/50">
             <GoogleMap
                mapContainerStyle={{ width: '100%', height: '100%' }}
                center={center}
                zoom={14}
                options={{...mapOptions, styles: mapOptions.styles, disableDefaultUI: true }}
            >
                 {directionsResponse ? (
                    <DirectionsRenderer
                        directions={directionsResponse}
                        options={{
                            suppressMarkers: true,
                            polylineOptions: {
                                strokeColor: '#f20d0d',
                                strokeWeight: 5,
                                zIndex: 50,
                            },
                        }}
                    />
                ) : (
                   location && (
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
                        <div className="w-4 h-4 bg-primary rounded-full relative z-10 shadow-[0_0_20px_rgba(242,13,13,0.8)] border-2 border-white"></div>
                        <div className="w-16 h-16 bg-primary/20 rounded-full absolute animate-ping"></div>
                    </div>
                   )
                )}
            </GoogleMap>
        </div>
        
        <div className="absolute top-[30%] left-[40%] z-0 flex h-4 w-4">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-4 w-4 bg-primary"></span>
        </div>
        <div className="absolute top-[45%] right-[20%] z-0 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-50"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
        </div>

        <div className="relative z-10 flex flex-col w-full pt-12 px-4 pb-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
            <div className="flex items-center justify-between mb-6">
                <Button variant="ghost" size="icon" className="flex items-center justify-center size-10 rounded-full bg-surface-dark/80 text-white shadow-lg backdrop-blur-sm border border-white/10" onClick={() => router.back()}>
                    <ArrowLeft/>
                </Button>
                <div className="text-sm font-bold tracking-widest text-primary uppercase bg-black/50 px-3 py-1 rounded-full border border-primary/30 backdrop-blur-md">
                    EATALYFT
                </div>
                <Button variant="ghost" size="icon" className="flex items-center justify-center size-10 rounded-full bg-surface-dark/80 text-white shadow-lg backdrop-blur-sm border border-white/10">
                    <UserIcon/>
                </Button>
            </div>
        </div>

        <div className="flex-1 pointer-events-none"></div>
        
        <div className="relative z-20 w-full bg-surface-dark rounded-t-3xl shadow-[0_-8px_30px_rgba(0,0,0,0.6)] border-t border-white/5 animate-in slide-in-from-bottom duration-500">
            <div className="flex justify-center pt-3 pb-1">
                <div className="h-1.5 w-12 rounded-full bg-gray-600"></div>
            </div>
            
            <Form {...form}>
                <form onSubmit={(e) => e.preventDefault()}>
                    <div className="glass-panel w-full p-4">
                        <RadioGroup value={bookingTime} onValueChange={setBookingTime} className="flex h-10 w-full items-center justify-center rounded-lg bg-black/40 p-1 mb-4">
                            <Label className={cn("flex cursor-pointer h-full grow items-center justify-center overflow-hidden rounded-md px-2 has-[:checked]:bg-primary has-[:checked]:shadow-md has-[:checked]:text-white text-gray-400 text-xs font-bold tracking-wide uppercase transition-all duration-200", bookingTime === 'now' && "bg-primary shadow-md text-white")}>
                                Ride Now
                                <RadioGroupItem value="now" className="sr-only"/>
                            </Label>
                            <Label className={cn("flex cursor-pointer h-full grow items-center justify-center overflow-hidden rounded-md px-2 has-[:checked]:bg-primary has-[:checked]:shadow-md has-[:checked]:text-white text-gray-400 text-xs font-bold tracking-wide uppercase transition-all duration-200", bookingTime === 'schedule' && "bg-primary shadow-md text-white")}>
                                Schedule
                                <RadioGroupItem value="schedule" className="sr-only"/>
                            </Label>
                        </RadioGroup>
                        
                        <div className="flex flex-col gap-3 relative">
                            <div className="absolute left-[22px] top-9 bottom-9 w-0.5 border-l-2 border-dotted border-gray-600 z-0"></div>
                            <div className="flex items-center gap-3 relative z-10">
                                <div className="size-6 rounded-full bg-primary/20 border border-primary text-primary flex items-center justify-center shrink-0">
                                    <Locate className="h-3 w-3"/>
                                </div>
                                <Autocomplete onLoad={(autocomplete) => setPickupAutocomplete(autocomplete)} onPlaceChanged={() => pickupAutocomplete && form.setValue('pickupLocation', pickupAutocomplete.getPlace().formatted_address || '')} bounds={autocompleteBounds}>
                                    <FormField control={form.control} name="pickupLocation" render={({ field }) => (
                                        <FormControl>
                                            <Input className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-xl text-white focus:outline-0 focus:ring-1 focus:ring-primary/50 border border-white/5 bg-black/40 h-12 placeholder:text-gray-500 px-4 text-sm font-medium" {...field} />
                                        </FormControl>
                                    )} />
                                </Autocomplete>
                            </div>
                            <div className="flex items-center gap-3 relative z-10">
                                <div className="size-6 rounded-full bg-white text-black flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(255,255,255,0.5)]">
                                    <MapPin className="h-3 w-3" />
                                </div>
                                <Autocomplete onLoad={(autocomplete) => setDropoffAutocomplete(autocomplete)} onPlaceChanged={() => dropoffAutocomplete && form.setValue('dropoffLocation', dropoffAutocomplete.getPlace().formatted_address || '')} bounds={autocompleteBounds}>
                                    <FormField control={form.control} name="dropoffLocation" render={({ field }) => (
                                        <FormControl>
                                            <Input autoFocus className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-xl text-white focus:outline-0 focus:ring-1 focus:ring-primary/50 border border-white/5 bg-surface-dark h-12 placeholder:text-gray-500 px-4 text-sm font-medium" placeholder="Where to?" {...field} />
                                        </FormControl>
                                    )} />
                                </Autocomplete>
                            </div>
                        </div>
                    </div>

                    <div className="px-6 mb-4 flex justify-between items-end mt-4">
                        <div>
                            <h2 className="text-lg font-bold">Choose a ride</h2>
                            {duration && <p className="text-xs text-gray-400">Estimated duration: {duration}</p>}
                        </div>
                        {distance && <div className="text-xs text-primary font-bold bg-primary/10 px-2 py-1 rounded uppercase tracking-wider">{distance}</div>}
                    </div>

                    <FormField control={form.control} name="rideClass" render={({ field }) => (
                        <RadioGroup onValueChange={field.onChange} value={field.value} className="flex overflow-x-auto no-scrollbar px-4 py-4 gap-4">
                            {rideClasses.map(ride => {
                                const rideImage = PlaceHolderImages.find(img => img.id === ride.imageId);
                                const distanceInKm = distance ? parseFloat(distance.replace(/[^\\d.]/g, '')) : 0;
                                const rideFare = distanceInKm > 0 ? Math.round(ride.pricePerKm * distanceInKm) : 0;

                                return (
                                    <FormItem key={ride.id} className="min-w-[140px]">
                                        <FormControl>
                                            <RadioGroupItem value={ride.id} className="sr-only" />
                                        </FormControl>
                                        <Label className={cn("flex flex-col p-3 rounded-2xl border bg-card-dark hover:bg-surface-dark transition-all duration-300 relative group cursor-pointer", field.value === ride.id ? "border-2 border-primary shadow-[0_0_20px_rgba(242,13,13,0.1)]" : "border-white/10")}>
                                            {field.value === ride.id && <div className="absolute top-2 right-2 text-primary"><CheckCircle className="h-4 w-4 fill-primary text-background" /></div>}
                                            <div className="w-full h-20 bg-contain bg-center bg-no-repeat mb-2 group-hover:scale-110 transition-transform duration-300" style={{backgroundImage: `url(${rideImage?.imageUrl})`, filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.5))'}}></div>
                                            <div className="flex flex-col items-start">
                                                <p className="text-white text-sm font-bold uppercase">{ride.name}</p>
                                                <p className="text-gray-400 text-xs">{ride.seats}</p>
                                                <p className="text-white text-base font-bold mt-1">{rideFare > 0 ? `₣${rideFare.toLocaleString()}` : '...'}</p>
                                            </div>
                                        </Label>
                                    </FormItem>
                                )
                            })}
                        </RadioGroup>
                    )}/>
                    
                    <div className="px-6 pb-8 pt-2">
                        <div className="flex items-center justify-between mb-4 py-2 border-t border-white/10">
                            <div className="flex items-center gap-3">
                                <div className="size-8 rounded bg-white text-black flex items-center justify-center">
                                    <Wallet className="text-[20px]"/>
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-sm font-medium text-white">EataPay Wallet</span>
                                    <span className="text-xs text-primary">Default</span>
                                </div>
                            </div>
                            <button className="text-xs text-gray-400 font-medium hover:text-white transition-colors">Change</button>
                        </div>
                        <div ref={sliderContainerRef} className="relative w-full h-14 bg-primary/10 rounded-full flex items-center p-1 my-4 border border-primary/20">
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <span className="text-sm font-bold text-primary/50 animate-pulse tracking-widest uppercase">
                                    {sliderValue > 95 ? "CONFIRMED" : "SLIDE TO CONFIRM"}
                                </span>
                            </div>
                            <Slider
                                value={[sliderValue]}
                                onValueChange={handleSliderChange}
                                onPointerUp={handleSliderRelease}
                                className="w-full h-full p-0 bg-transparent"
                                rangeClassName="bg-primary"
                                thumbClassName="h-12 w-12 bg-white flex items-center justify-center shadow-lg cursor-pointer"
                            >
                                <ArrowRight className="text-primary h-6 w-6" />
                            </Slider>
                        </div>
                        <p className="text-center text-[10px] text-gray-500 font-body">By confirming, you agree to our Terms of Service.</p>
                    </div>
                </form>
            </Form>
        </div>
    </div>
  );
}

const libraries: ('places')[] = ['places'];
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
