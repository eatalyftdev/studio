'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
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
  Menu,
  Bell,
  Star,
  Layers,
  MoreVertical,
  Home,
  Briefcase,
  Plus,
  Rocket,
  Bike,
  Zap,
  ChevronDown,
  LocateFixed,
  History,
  ShieldCheck,
  Package,
  Package2,
  Mail,
  Shield,
  Smartphone,
  Pin,
  Building,
  KeyRound,
  BedDouble,
  Ticket,
  Sparkles,
  Wrench,
  Bus,
  Utensils,
  Car,
  Truck,
  Gem,
  Schedule,
  Search,
  Users,
  Calendar,
  X,
  PlaneTakeoff,
  Bed,
  Bath,
  Fullscreen,
  PlaneLanding,
  ArrowUpDown,
  List,
  Map as MapIcon,
  Maximize,
  Flame,
  Heart,
  MessageSquare,
  Power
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
});

type RideFormValue = z.infer<typeof formSchema>;

const rideClasses = [
    { id: 'eata-x', name: 'Speedster', pricePerKm: 600, icon: Rocket, imageId: 'vehicle-speedster', seats: '1 seat', popular: true },
    { id: 'eata-eco', name: 'Eco-Pod', pricePerKm: 400, icon: Car, imageId: 'vehicle-ecopod', seats: '4 seats' },
    { id: 'eata-van', name: 'Cargo', pricePerKm: 800, icon: Truck, imageId: 'vehicle-cargo', seats: 'Large' },
    { id: 'eata-luxe', name: 'Luxe', pricePerKm: 1200, icon: Gem, imageId: 'vehicle-premium', seats: '4 seats' },
];

const paymentMethods = [
    { id: 'wallet', name: 'Wallet', icon: Wallet },
    { id: 'card', name: 'Card', icon: CreditCard },
    { id: 'cash', name: 'Cash', icon: CircleDollarSign },
];

const mapOptions: google.maps.MapOptions = {
    disableDefaultUI: true,
    zoomControl: false,
    mapId: 'eatalyft_dark_map',
};

function RidePageContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { location } = useGeolocation();
  const [loading, setLoading] = useState(false);
  const [bookingTime, setBookingTime] = useState('now');
  const [currentTime, setCurrentTime] = useState('');
  
  const [pickupAutocomplete, setPickupAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [dropoffAutocomplete, setDropoffAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  
  const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);
  const [distance, setDistance] = useState<string>('');
  const [duration, setDuration] = useState<string>('');

  const [sliderValue, setSliderValue] = useState(0);
  const sliderContainerRef = useRef<HTMLDivElement>(null);

  const [sheetPosition, setSheetPosition] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const startY = useRef(0);
  const startHeight = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 60000);
    setCurrentTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    return () => clearInterval(timer);
  }, []);

  const form = useForm<RideFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      pickupLocation: '',
      dropoffLocation: '',
      rideClass: 'eata-x',
      paymentMethod: 'wallet',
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
        } else {
            form.setValue('pickupLocation', 'Current Location');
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
    if (value[0] >= 95) {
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

    const newRideRef = doc(collection(firestore, 'rides'));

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

    addDocumentNonBlocking(newRideRef, rideData);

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
    return new window.google.maps.Circle({ center, radius: 50000 }).getBounds(); // 50km radius
  }, [location]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsDragging(true);
    startY.current = e.touches[0].clientY;
    if (sheetRef.current) {
        startHeight.current = sheetRef.current.clientHeight;
    }
    };

    const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isDragging || !sheetRef.current) return;
    const currentY = e.touches[0].clientY;
    const deltaY = currentY - startY.current;
    const newHeight = startHeight.current - deltaY;
    
    // Clamp height between min and max
    const minHeight = 300; 
    const maxHeight = window.innerHeight * 0.9;
    const clampedHeight = Math.max(minHeight, Math.min(newHeight, maxHeight));

    sheetRef.current.style.height = `${clampedHeight}px`;
    };

    const handleTouchEnd = () => {
    setIsDragging(false);
    if (!sheetRef.current) return;

    const currentHeight = sheetRef.current.clientHeight;
    const snapPoint = window.innerHeight * 0.5;

    // Snap logic
    if (currentHeight > snapPoint) {
        sheetRef.current.style.height = `${window.innerHeight * 0.9}px`;
    } else {
        sheetRef.current.style.height = '300px'; 
    }
    };


  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }
  
  return (
    <div className="relative flex h-screen w-full flex-col max-w-md mx-auto bg-background-dark text-white font-display">
      {/* Map Layer */}
      <div className="absolute inset-0 z-0">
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
                              strokeOpacity: 0.8,
                              strokeWeight: 6,
                              zIndex: 50,
                          },
                      }}
                  />
                )}
                {location && (
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
                      <div className="w-4 h-4 bg-primary rounded-full relative z-10 shadow-neon border-2 border-white"></div>
                      <div className="w-16 h-16 bg-primary/20 rounded-full absolute animate-ping"></div>
                  </div>
                )}
          </GoogleMap>
          <div className="absolute inset-0 map-overlay-gradient pointer-events-none"></div>
      </div>
      
      {/* UI Layer */}
      <div className="relative z-10 flex flex-col flex-1">
        <header className="pt-12 px-4 pb-4">
          <div className="flex items-center justify-between mb-4">
              <Button variant="ghost" size="icon" className="p-2 rounded-full bg-surface-dark/80 backdrop-blur-md text-white border border-white/5 shadow-lg" onClick={() => router.back()}>
                <ArrowLeft/>
              </Button>
              <div className="flex flex-col items-center">
                <span className="text-xs font-bold text-primary tracking-widest uppercase">EATALYFT</span>
                <span className="text-xs text-white/60">Good evening, {user.displayName?.split(' ')[0]} - {currentTime}</span>
              </div>
              <Button variant="ghost" size="icon" className="p-2 rounded-full bg-surface-dark/80 backdrop-blur-md text-white border border-white/5 shadow-lg relative">
                <Bell />
                <span className="absolute top-2 right-2 w-2 h-2 bg-primary rounded-full"></span>
              </Button>
            </div>
        </header>

        <div className="flex-1"></div>

        {/* Bottom Sheet */}
        <div ref={sheetRef} onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd} className="glass-panel rounded-t-3xl pt-2 pb-8 flex flex-col shadow-[0_-10px_40px_rgba(0,0,0,0.5)] transition-height duration-300 ease-out" style={{height: '50vh'}}>
             <div className="w-full flex justify-center pt-2 pb-1">
                <div className="w-12 h-1.5 bg-white/20 rounded-full"></div>
            </div>
            <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col h-full">
                <div className="flex-1 overflow-y-auto no-scrollbar">
                    <div className="px-5 py-3">
                        <RadioGroup defaultValue="now" className="flex h-10 w-full items-center justify-center rounded-lg bg-black/40 p-1 mb-4">
                            <Label className="flex cursor-pointer h-full grow items-center justify-center overflow-hidden rounded-md px-2 has-[:checked]:bg-primary has-[:checked]:shadow-md has-[:checked]:text-white text-gray-400 text-xs font-bold tracking-wide uppercase transition-all duration-200">
                                Ride Now
                                <RadioGroupItem value="now" className="sr-only"/>
                            </Label>
                            <Label className="flex cursor-pointer h-full grow items-center justify-center overflow-hidden rounded-md px-2 has-[:checked]:bg-primary has-[:checked]:shadow-md has-[:checked]:text-white text-gray-400 text-xs font-bold tracking-wide uppercase transition-all duration-200">
                                Schedule
                                <RadioGroupItem value="schedule" className="sr-only"/>
                            </Label>
                        </RadioGroup>
                         <div className="flex flex-col gap-3 relative">
                            <div className="absolute left-[11px] top-6 bottom-6 w-0.5 border-l-2 border-dotted border-gray-600 z-0"></div>
                            <div className="flex items-center gap-3 relative z-10">
                                <div className="size-6 rounded-full bg-primary/20 border border-primary text-primary flex items-center justify-center shrink-0"><LocateFixed className="h-3 w-3"/></div>
                                <Autocomplete onLoad={(autocomplete) => setPickupAutocomplete(autocomplete)} onPlaceChanged={() => pickupAutocomplete && form.setValue('pickupLocation', pickupAutocomplete.getPlace().formatted_address || '')} bounds={autocompleteBounds}>
                                    <FormField control={form.control} name="pickupLocation" render={({ field }) => (
                                        <FormControl>
                                            <Input className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-xl text-white focus:outline-0 focus:ring-1 focus:ring-primary/50 border border-white/5 bg-black/40 h-12 placeholder:text-gray-500 px-4 text-sm font-medium" {...field} />
                                        </FormControl>
                                    )} />
                                </Autocomplete>
                            </div>
                            <div className="flex items-center gap-3 relative z-10">
                                <div className="size-6 rounded-full bg-white text-black flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(255,255,255,0.5)]"><MapPin className="h-4 w-4" /></div>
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

                    <div className="px-5 pt-2 pb-2 flex justify-between items-end">
                        <h3 className="text-white/50 text-xs font-bold uppercase tracking-wider">Select Vehicle</h3>
                        {duration && <span className="text-primary text-xs font-bold">{duration}</span>}
                    </div>

                    <Controller
                        name="rideClass"
                        control={form.control}
                        render={({ field }) => (
                        <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex flex-col gap-3 px-5">
                           {rideClasses.map((ride, index) => {
                                const rideImage = PlaceHolderImages.find(img => img.id === ride.imageId);
                                const distanceInKm = distance ? parseFloat(distance.replace(/[^\\d.]/g, '')) : 0;
                                const rideFare = distanceInKm > 0 ? Math.round(ride.pricePerKm * distanceInKm) : 0;
                                
                                return (
                                    <FormItem key={ride.id}>
                                         <FormControl>
                                             <RadioGroupItem value={ride.id} className="sr-only"/>
                                         </FormControl>
                                         <Label className={cn("relative group rounded-xl border-2 transition-colors cursor-pointer", field.value === ride.id ? "bg-surface-card/40 border-primary shadow-[0_0_15px_rgba(242,13,13,0.15)]" : "bg-surface-card/40 border-white/5 hover:bg-surface-card hover:border-white/10")}>
                                            {ride.popular && (
                                                 <div className="absolute top-0 right-0 bg-primary px-2 py-0.5 rounded-bl-lg">
                                                    <p className="text-[10px] font-bold text-white uppercase tracking-wide">Best Value</p>
                                                </div>
                                            )}
                                            <div className="flex items-center gap-4 px-4 py-3 justify-between">
                                                <div className="flex items-center gap-4">
                                                    <div className="relative h-14 w-20 flex-shrink-0">
                                                        {rideImage && <div className="absolute inset-0 bg-contain bg-no-repeat bg-center" style={{backgroundImage: `url(${rideImage.imageUrl})`}}></div>}
                                                    </div>
                                                    <div className="flex flex-col justify-center">
                                                        <p className="text-white text-lg font-bold leading-tight">{ride.name}</p>
                                                        <div className="flex items-center gap-1.5 mt-1">
                                                            <UserIcon className="text-white/50 h-3 w-3"/>
                                                            <p className="text-white/70 text-xs font-medium">{ride.seats}</p>
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="shrink-0 flex flex-col items-end">
                                                    <p className="text-white text-lg font-bold">₣{rideFare > 0 ? rideFare.toLocaleString() : '...'}</p>
                                                </div>
                                            </div>
                                        </Label>
                                    </FormItem>
                                )
                            })}
                        </RadioGroup>
                    )}/>
                </div>
                <div className="mt-auto px-5 pb-safe">
                    <div className="flex items-center justify-between mb-4 px-1">
                        <Controller
                            name="paymentMethod"
                            control={form.control}
                            render={({ field }) => (
                            <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex items-center gap-2">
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
                        <div className="flex items-center gap-2 text-primary cursor-pointer hover:underline">
                            <span className="text-xs font-bold uppercase tracking-wide">Promo Code</span>
                        </div>
                    </div>
                    <div ref={sliderContainerRef} className="relative w-full h-14 bg-black/30 rounded-full flex items-center p-1 my-4 border border-white/10">
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <span className={cn("text-sm font-bold text-white/50 tracking-widest uppercase transition-opacity", sliderValue > 5 && 'opacity-0')}>
                                SLIDE TO CONFIRM
                            </span>
                        </div>
                        <Slider
                            value={[sliderValue]}
                            onValueChange={handleSliderChange}
                            onPointerUp={handleSliderRelease}
                            className="w-full h-full p-0 bg-transparent"
                            rangeClassName="bg-primary opacity-70"
                            thumbClassName="h-12 w-12 bg-white flex items-center justify-center shadow-lg cursor-pointer"
                        >
                            <ArrowRight className="text-primary h-6 w-6" />
                        </Slider>
                    </div>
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

    