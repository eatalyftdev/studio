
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
import { ArrowRight, User as UserIcon, CreditCard, Wallet, CircleDollarSign, Search, Car, Briefcase, Gem, GraduationCap, Home, Star, Check, Info, Locate, Plus, Minus, ArrowLeft, Clock } from 'lucide-react';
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

const formSchema = z.object({
  pickupLocation: z.string().min(1, 'Pickup location is required.'),
  dropoffLocation: z.string().min(1, 'Dropoff location is required.'),
  rideClass: z.string(),
  paymentMethod: z.string(),
  bookingTime: z.string().default('now'),
});

type RideFormValue = z.infer<typeof formSchema>;

const rideClasses = [
  { id: 'eata-eco', name: 'Eata-Eco', pricePerKm: 400, icon: Car, imageId: 'vehicle-lyftgo', seats: '1-3' },
  { id: 'eata-x', name: 'Eata-X', pricePerKm: 600, icon: Briefcase, imageId: 'vehicle-image-red', seats: '1-4', popular: true },
  { id: 'eata-luxe', name: 'Eata-Luxe', pricePerKm: 1200, icon: Gem, imageId: 'vehicle-premium', seats: '1-4' },
  { id: 'eata-van', name: 'Eata-Van', pricePerKm: 800, icon: Car, imageId: 'vehicle-business', seats: '1-6' },
];

const paymentMethods = [
    { id: 'wallet', name: 'Wallet', icon: Wallet },
    { id: 'card', name: 'Card', icon: CreditCard },
    { id: 'cash', name: 'Cash', icon: CircleDollarSign },
]

const savedPlaces = [
    { label: 'Home', icon: Home, disabled: true },
    { label: 'Work', icon: Briefcase, disabled: true },
    { label: 'Saved', icon: Star, disabled: true },
]

const mapOptions: google.maps.MapOptions = {
    disableDefaultUI: true,
    zoomControl: false,
    mapId: 'eatalyft_dark_map',
    styles: [ 
        { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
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
  
  const [pickupAutocomplete, setPickupAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [dropoffAutocomplete, setDropoffAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [sliderValue, setSliderValue] = useState(0);

  const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);
  const [distance, setDistance] = useState<string>('');
  const [duration, setDuration] = useState<string>('');

  const pickupInputRef = useRef<HTMLInputElement>(null);
  const dropoffInputRef = useRef<HTMLInputElement>(null);
  const sliderContainerRef = useRef<HTMLDivElement>(null);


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
      geocoder.geocode({ location }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          form.setValue('pickupLocation', results[0].formatted_address);
          if (pickupInputRef.current) {
            pickupInputRef.current.value = results[0].formatted_address;
          }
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
    
  const onSubmit = async () => {
    const data = form.getValues();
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

    const distanceInKm = parseFloat(distance.replace(' km', ''));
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
      duration: parseInt(duration),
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

  const handleSlideComplete = (value: number) => {
    if (value === 100) {
      form.handleSubmit(onSubmit)();
    }
    setTimeout(() => setSliderValue(0), 500); // Reset slider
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

  return (
    <div className="bg-background-dark font-display text-white overflow-hidden h-screen w-full flex flex-col relative">
        <div className="absolute inset-0 z-0 w-full h-full">
            <GoogleMap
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
                            polylineOptions: {
                                strokeColor: '#f20d0d',
                                strokeWeight: 4,
                            },
                        }}
                    />
                )}
                 {location && !directionsResponse && (
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
                        <div className="w-4 h-4 bg-primary rounded-full relative z-10 shadow-[0_0_20px_rgba(242,13,13,0.8)] border-2 border-white"></div>
                        <div className="w-16 h-16 bg-primary/20 rounded-full absolute animate-ping"></div>
                    </div>
                )}
            </GoogleMap>
            <div className="absolute inset-0 bg-black/30 pointer-events-none"></div>
        </div>

        <Form {...form}>
        <form onSubmit={(e) => e.preventDefault()} className="relative z-10 flex flex-col h-full pointer-events-none">
            <div className="flex flex-col w-full px-4 pt-12 pb-4 pointer-events-auto">
                <div className="shadow-2xl shadow-black/50">
                     <div className="bg-surface-dark/90 backdrop-blur-md border border-white/10 rounded-full p-1.5 flex items-center gap-3 pr-4">
                        <div className="bg-surface-card w-10 h-10 rounded-full flex items-center justify-center shrink-0 ml-1">
                            <UserIcon className="text-primary"/>
                        </div>
                         <div className="flex-1 flex flex-col justify-center h-full">
                            <Label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider leading-none mb-0.5">Pick-up</Label>
                             <Autocomplete onLoad={setPickupAutocomplete} onPlaceChanged={() => pickupAutocomplete && form.setValue('pickupLocation', pickupAutocomplete.getPlace().formatted_address || '')} bounds={autocompleteBounds}>
                                <FormField control={form.control} name="pickupLocation" render={({ field }) => (
                                    <FormItem>
                                    <FormControl>
                                        <input ref={pickupInputRef} className="bg-transparent border-none p-0 text-sm text-white font-medium focus:ring-0 w-full h-auto leading-none placeholder-gray-500" type="text" {...field} />
                                    </FormControl>
                                    </FormItem>
                                )}/>
                             </Autocomplete>
                        </div>
                        <div className="w-px h-6 bg-white/10 mx-1"></div>
                        <div className="flex-1 flex flex-col justify-center h-full">
                            <Label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider leading-none mb-0.5">Where to?</Label>
                            <Autocomplete onLoad={setDropoffAutocomplete} onPlaceChanged={() => dropoffAutocomplete && form.setValue('dropoffLocation', dropoffAutocomplete.getPlace().formatted_address || '')} bounds={autocompleteBounds}>
                                <FormField control={form.control} name="dropoffLocation" render={({ field }) => (
                                    <FormItem>
                                    <FormControl>
                                        <input ref={dropoffInputRef} className="bg-transparent border-none p-0 text-sm text-white font-medium focus:ring-0 w-full h-auto leading-none placeholder-gray-500" placeholder="Enter destination" type="text" {...field} />
                                    </FormControl>
                                    </FormItem>
                                )}/>
                            </Autocomplete>
                        </div>
                         <button type="button" onClick={calculateRoute} className="bg-primary/20 p-2 rounded-full text-primary hover:bg-primary hover:text-white transition-colors">
                            <Search />
                        </button>
                    </div>
                </div>
            </div>

            <div className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col gap-3 pointer-events-auto">
                <Button type="button" variant="ghost" className="flex items-center justify-center w-10 h-10 bg-surface-dark/90 backdrop-blur rounded-lg text-white shadow-lg border border-white/10 active:scale-95 transition-transform">
                    <Locate />
                </Button>
                <div className="flex flex-col bg-surface-dark/90 backdrop-blur rounded-lg border border-white/10 shadow-lg overflow-hidden">
                    <Button type="button" variant="ghost" className="flex items-center justify-center w-10 h-10 text-white active:bg-white/10 transition-colors border-b border-white/10 rounded-none">
                        <Plus />
                    </Button>
                     <Button type="button" variant="ghost" className="flex items-center justify-center w-10 h-10 text-white active:bg-white/10 transition-colors rounded-none">
                        <Minus />
                    </Button>
                </div>
            </div>
            
            <div className="flex-1"></div>

            <div className="absolute bottom-0 left-0 w-full z-20 flex flex-col pointer-events-auto">
                <div className="flex gap-3 px-4 pb-4 overflow-x-auto no-scrollbar">
                    {savedPlaces.map(place => (
                        <Button key={place.label} type="button" variant="ghost" className="flex items-center gap-2 bg-surface-dark/90 backdrop-blur-md px-4 py-2.5 rounded-full border border-white/10 shadow-lg active:scale-95 transition-transform shrink-0 h-auto" disabled={place.disabled}>
                            <place.icon className="text-primary text-[18px]"/>
                            <span className="text-sm font-medium">{place.label}</span>
                        </Button>
                    ))}
                </div>

                <div className="bg-surface-dark w-full rounded-t-3xl pt-2 pb-8 shadow-[0_-10px_40px_rgba(0,0,0,0.5)] border-t border-white/5 relative">
                    <div className="w-12 h-1 bg-white/20 rounded-full mx-auto mb-4"></div>
                    <div className="px-6 mb-4 flex justify-between items-end">
                        <div>
                            <h2 className="text-lg font-bold">Choose a ride</h2>
                            <p className="text-xs text-gray-400">Recommended for you</p>
                        </div>
                        {duration && <div className="text-xs text-primary font-bold bg-primary/10 px-2 py-1 rounded uppercase tracking-wider flex items-center gap-1"><Clock className="h-3 w-3"/>~ {duration}</div>}
                    </div>

                    <FormField control={form.control} name="rideClass" render={({ field }) => (
                         <RadioGroup onValueChange={field.onChange} value={field.value} className="flex overflow-x-auto no-scrollbar px-6 gap-4 pb-6 snap-x">
                            {rideClasses.map(ride => {
                                const rideImage = PlaceHolderImages.find(img => img.id === ride.imageId);
                                const distanceInKm = distance ? parseFloat(distance.replace(' km', '')) : 0;
                                const rideFare = Math.round(ride.pricePerKm * distanceInKm);

                                return (
                                    <FormItem key={ride.id} className="snap-center shrink-0 min-w-[140px]">
                                        <FormControl>
                                            <RadioGroupItem value={ride.id} className="sr-only" />
                                        </FormControl>
                                        <Label className={cn(
                                            "flex flex-col p-3 rounded-2xl border bg-card-dark hover:bg-surface-highlight transition-all duration-300 relative group cursor-pointer",
                                            field.value === ride.id ? "border-2 border-primary shadow-[0_0_20px_rgba(242,13,13,0.1)] scale-105" : "border-card-border"
                                        )}>
                                            {ride.popular && (
                                                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shadow-sm">
                                                    Popular
                                                </div>
                                            )}
                                            <div className="h-16 w-full mb-2 flex items-center justify-center">
                                                {rideImage && <Image alt={ride.name} width={120} height={60} className={cn("object-contain drop-shadow-xl transition-all duration-300", field.value === ride.id ? 'scale-110': 'grayscale') } src={rideImage.imageUrl} data-ai-hint={rideImage.imageHint} />}
                                            </div>
                                            <div className="mt-auto">
                                                <div className="flex justify-between items-center">
                                                    <h3 className={cn("font-bold text-lg leading-tight", field.value === ride.id && "text-primary")}>{ride.name}</h3>
                                                     {field.value === ride.id && <Check className="text-primary h-5 w-5"/>}
                                                </div>
                                                <p className="text-xs text-gray-300 mb-2">{ride.seats} seats</p>
                                                <p className="font-bold text-white text-xl">₣{rideFare > 0 ? rideFare.toFixed(2) : '---'}</p>
                                            </div>
                                        </Label>
                                    </FormItem>
                                )
                            })}
                        </RadioGroup>
                    )} />

                    <div className="px-6 mt-2 space-y-4">
                        <div className="flex items-center justify-between py-2 border-y border-white/5">
                            <FormField control={form.control} name="paymentMethod" render={({ field }) => (
                               <RadioGroup onValueChange={field.onChange} value={field.value} className="flex items-center gap-3">
                                   {paymentMethods.map(method => (
                                       <FormItem key={method.id}>
                                           <FormControl>
                                                <RadioGroupItem value={method.id} className="sr-only" />
                                           </FormControl>
                                           <Label className={cn("flex items-center justify-center w-10 h-10 rounded-xl border-2 cursor-pointer transition-all", field.value === method.id ? 'bg-primary border-primary' : 'bg-black/20 border-transparent hover:border-white/50')}>
                                               <method.icon className="h-5 w-5"/>
                                           </Label>
                                       </FormItem>
                                   ))}
                               </RadioGroup>
                            )} />
                            <button type='button' className="text-primary text-xs font-bold uppercase tracking-wide">Change</button>
                        </div>
                        
                         <div ref={sliderContainerRef} className="relative w-full h-14 bg-black/20 rounded-full overflow-hidden border border-white/10 group">
                            <Slider
                                value={[sliderValue]}
                                onValueChange={(value) => setSliderValue(value[0])}
                                onValueCommit={(value) => handleSlideComplete(value[0])}
                                max={100}
                                step={1}
                                className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                                thumbClassName="opacity-0"
                                rangeClassName="bg-primary/50"
                            />
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <span className={cn("text-base font-bold uppercase tracking-widest text-white/50 transition-opacity duration-300", sliderValue > 10 && 'opacity-0')}>
                                    Slide to Request
                                </span>
                            </div>
                            <div
                                className="absolute inset-y-0 left-0 h-full bg-primary flex items-center justify-end pr-2 rounded-full shadow-[0_0_20px_rgba(242,13,13,0.5)]"
                                style={{ width: `${sliderValue}%` }}
                            >
                            </div>
                             <div className="absolute inset-y-1 left-1 size-12 bg-white rounded-full flex items-center justify-center shadow-lg transition-transform" style={{ transform: `translateX(${sliderValue / 100 * ((sliderContainerRef.current?.offsetWidth ?? 0) - 56)}px)` }}>
                                <ArrowRight className="text-primary h-6 w-6" />
                            </div>
                        </div>

                    </div>
                </div>
            </div>
            </form>
        </Form>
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
