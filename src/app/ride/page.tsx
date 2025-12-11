'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { collection, doc, serverTimestamp } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Briefcase, Car, GraduationCap, Gem, ArrowLeft, User as UserIcon, CreditCard, Wallet, CircleDollarSign } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { LocationInput } from '@/components/location-input';
import { useLoadScript } from '@react-google-maps/api';
import { Label } from '@/components/ui/label';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useGeolocation } from '@/hooks/use-geolocation';

const formSchema = z.object({
  pickupLocation: z.string().min(1, 'Pickup location is required.'),
  dropoffLocation: z.string().min(1, 'Dropoff location is required.'),
  rideClass: z.string(),
  paymentMethod: z.string(),
  bookingTime: z.string().default('now'),
});

type RideFormValue = z.infer<typeof formSchema>;

const rideClasses = [
  { id: 'lyftgo', name: 'LyftGo', pricePerKm: 600, icon: Car, imageId: 'vehicle-lyftgo', seats: '1-4' },
  { id: 'business', name: 'Lyft Business', pricePerKm: 1000, icon: Briefcase, imageId: 'vehicle-business', seats: '1-3' },
  { id: 'student', name: 'Lyft Student', pricePerKm: 800, icon: GraduationCap, imageId: 'vehicle-student', seats: '1-2' },
  { id: 'premium', name: 'Lyft Premium', pricePerKm: 2000, icon: Gem, imageId: 'vehicle-premium', seats: '1-3' },
];

const paymentMethods = [
    { id: 'wallet', name: 'Wallet', icon: Wallet },
    { id: 'card', name: 'Card', icon: CreditCard },
    { id: 'cash', name: 'Cash', icon: CircleDollarSign },
]

function RidePageContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { location } = useGeolocation();
  const [loading, setLoading] = useState(false);
  const [estimatedDistance, setEstimatedDistance] = useState(0);

  const mapBgImage = PlaceHolderImages.find(img => img.id === 'map-background');

  const form = useForm<RideFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      pickupLocation: '',
      dropoffLocation: '',
      rideClass: 'lyftgo',
      paymentMethod: 'wallet',
      bookingTime: 'now',
    },
  });

  useEffect(() => {
    if (location) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location }, (results, status) => {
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

  const fare = useMemo(() => {
    const rideClass = rideClasses.find(rc => rc.id === selectedRideClassId);
    if (!rideClass || estimatedDistance === 0) return 0;
    return Math.round(rideClass.pricePerKm * estimatedDistance);
  }, [selectedRideClassId, estimatedDistance]);

  useEffect(() => {
    if (pickupValue && dropoffValue && pickupValue !== 'Current Location' && dropoffValue !== '') {
      // Simulate distance calculation. In a real app, use the Distance Matrix API.
      setEstimatedDistance(Math.floor(Math.random() * (25 - 3) + 3));
    } else {
      setEstimatedDistance(0);
    }
  }, [pickupValue, dropoffValue]);

  if (isUserLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }
    
  const onSubmit = async (data: RideFormValue) => {
    setLoading(true);

    const ridesCollectionRef = collection(firestore, 'users', user.uid, 'rides');
    const newRideRef = doc(ridesCollectionRef);

    const rideData = {
      id: newRideRef.id,
      userId: user.uid,
      driverId: null,
      pickupLocation: data.pickupLocation,
      dropoffLocation: data.dropoffLocation,
      fare: fare,
      status: 'requested',
      rideClass: data.rideClass,
      paymentMethod: data.paymentMethod,
      createdAt: serverTimestamp(),
    };

    setDocumentNonBlocking(newRideRef, rideData, {});

    toast({
      title: 'Ride Requested!',
      description: 'We are looking for a driver for you.',
    });

    form.reset();
    setLoading(false);
  };

  return (
    <div className="relative flex h-screen w-full flex-col group/design-root overflow-hidden">
        {mapBgImage && (
             <div className="absolute inset-0 z-0 bg-cover bg-center grayscale contrast-125 brightness-50"
                  style={{ backgroundImage: `url(${mapBgImage.imageUrl})` }}>
             </div>
        )}
        <div className="absolute top-[30%] left-[40%] z-0 flex h-4 w-4">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-4 w-4 bg-primary"></span>
        </div>
        <div className="absolute top-[45%] right-[20%] z-0 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-50"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
        </div>

        <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
            <div className="relative z-10 flex flex-col w-full pt-12 px-4 pb-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
                <div className="flex items-center justify-between mb-6">
                    <Button type="button" variant="outline" size="icon" className="rounded-full bg-surface-dark/80 text-white shadow-lg backdrop-blur-sm border-white/10" onClick={() => router.back()}>
                        <ArrowLeft />
                    </Button>
                     <div className="text-sm font-bold tracking-widest text-primary uppercase bg-black/50 px-3 py-1 rounded-full border border-primary/30 backdrop-blur-md">
                        EATALYFT
                    </div>
                    <Button type="button" variant="outline" size="icon" className="rounded-full bg-surface-dark/80 text-white shadow-lg backdrop-blur-sm border-white/10" onClick={() => router.push('/profile')}>
                        <UserIcon />
                    </Button>
                </div>
                <div className="glass-panel w-full rounded-2xl p-4 shadow-2xl">
                    <FormField
                        control={form.control}
                        name="bookingTime"
                        render={({ field }) => (
                            <RadioGroup
                                onValueChange={field.onChange}
                                defaultValue={field.value}
                                className="flex h-10 w-full items-center justify-center rounded-lg bg-black/40 p-1 mb-4"
                            >
                                <FormItem className="flex-1">
                                    <FormControl>
                                        <Label className={cn("flex cursor-pointer h-full grow items-center justify-center overflow-hidden rounded-md px-2 text-gray-400 text-xs font-bold tracking-wide uppercase transition-all duration-200", form.getValues('bookingTime') === 'now' && "bg-primary shadow-md text-white")}>
                                            <RadioGroupItem value="now" className="sr-only" />
                                            Ride Now
                                        </Label>
                                    </FormControl>
                                </FormItem>
                                <FormItem className="flex-1">
                                    <FormControl>
                                         <Label className={cn("flex cursor-pointer h-full grow items-center justify-center overflow-hidden rounded-md px-2 text-gray-400 text-xs font-bold tracking-wide uppercase transition-all duration-200", form.getValues('bookingTime') === 'later' && "bg-primary shadow-md text-white")}>
                                            <RadioGroupItem value="later" className="sr-only" />
                                            Schedule
                                        </Label>
                                    </FormControl>
                                </FormItem>
                            </RadioGroup>
                        )}
                    />

                    <div className="flex flex-col gap-3 relative">
                        <div className="absolute left-[18px] top-7 bottom-7 w-0.5 border-l-2 border-dotted border-gray-600 z-0"></div>
                        <FormField
                            control={form.control}
                            name="pickupLocation"
                            render={({ field }) => (
                                <FormItem className="flex items-center gap-3 relative z-10">
                                    <div className="size-8 rounded-full bg-primary/20 border border-primary text-primary flex items-center justify-center shrink-0">
                                        <Car className="h-4 w-4" />
                                    </div>
                                    <FormControl>
                                        <LocationInput
                                            onPlaceSelect={(place) => field.onChange(place?.formatted_address || '')}
                                            defaultValue={field.value}
                                            className="!h-12 !text-sm"
                                        />
                                    </FormControl>
                                </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="dropoffLocation"
                            render={({ field }) => (
                                <FormItem className="flex items-center gap-3 relative z-10">
                                    <div className="size-8 rounded-full bg-white text-black flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(255,255,255,0.5)]">
                                        <GraduationCap className="h-4 w-4" />
                                    </div>
                                    <FormControl>
                                        <LocationInput
                                            onPlaceSelect={(place) => field.onChange(place?.formatted_address || '')}
                                            placeholder="Where to?"
                                            className="!h-12 !text-sm"
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                </div>
            </div>

            <div className="flex-1 pointer-events-none"></div>

            <div className="relative z-20 w-full bg-surface-dark rounded-t-3xl shadow-[0_-8px_30px_rgba(0,0,0,0.6)] border-t border-white/5 animate-in slide-in-from-bottom duration-500 mt-auto">
                <div className="flex justify-center pt-3 pb-1">
                    <div className="h-1.5 w-12 rounded-full bg-gray-600"></div>
                </div>
                <FormField
                    control={form.control}
                    name="rideClass"
                    render={({ field }) => (
                        <RadioGroup
                            onValueChange={field.onChange}
                            defaultValue={field.value}
                            className="flex w-full overflow-x-auto no-scrollbar px-4 py-4 gap-4"
                        >
                            {rideClasses.map(ride => {
                                const rideImage = PlaceHolderImages.find(img => img.id === ride.imageId);
                                const rideFare = Math.round(ride.pricePerKm * estimatedDistance);
                                return (
                                <FormItem key={ride.id} className="min-w-[140px]">
                                    <FormControl>
                                         <Label className={cn("flex flex-col p-3 rounded-2xl border-2 hover:bg-white/5 transition-all cursor-pointer", field.value === ride.id ? "bg-gradient-to-br from-primary/20 to-surface-dark border-primary" : "bg-surface-dark border-white/10")}>
                                            <RadioGroupItem value={ride.id} className="sr-only"/>
                                            <div className="w-full h-20 bg-contain bg-center bg-no-repeat mb-2 scale-110 group-hover:scale-125 transition-transform duration-300" 
                                                 style={{ backgroundImage: `url(${rideImage?.imageUrl})`, filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.5))' }}>
                                            </div>
                                            <div className="flex flex-col items-start">
                                                <p className="text-white text-sm font-bold uppercase">{ride.name}</p>
                                                <p className="text-gray-400 text-xs">{ride.seats} seats</p>
                                                <p className="text-white text-base font-bold mt-1">₣{rideFare}</p>
                                            </div>
                                        </Label>
                                    </FormControl>
                                </FormItem>
                            )})}
                        </RadioGroup>
                    )}
                />

                <div className="px-6 pb-8 pt-2">
                     <FormField
                        control={form.control}
                        name="paymentMethod"
                        render={({ field }) => (
                            <RadioGroup
                                onValueChange={field.onChange}
                                defaultValue={field.value}
                                className="flex items-center justify-between mb-4 py-2 border-y border-white/10"
                            >
                                <div className="flex items-center gap-3">
                                {paymentMethods.map(method => {
                                    const Icon = method.icon;
                                    return (
                                        <FormItem key={method.id}>
                                            <FormControl>
                                                <Label className={cn("flex items-center justify-center size-10 rounded-xl border-2 cursor-pointer transition-all", field.value === method.id ? 'bg-primary border-primary' : 'bg-black/20 border-transparent hover:border-white/50')}>
                                                    <RadioGroupItem value={method.id} className="sr-only"/>
                                                    <Icon className="h-5 w-5"/>
                                                </Label>
                                            </FormControl>
                                        </FormItem>
                                    )
                                })}
                                </div>
                                <span className="text-sm font-medium capitalize">{field.value}</span>
                            </RadioGroup>
                        )}
                    />

                    <Button type="submit" className="group w-full h-14 bg-primary hover:bg-red-600 rounded-xl flex items-center justify-between px-2 relative overflow-hidden shadow-[0_0_20px_rgba(242,13,13,0.4)] transition-all active:scale-[0.98]">
                        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
                            <span className="text-white font-bold tracking-widest uppercase text-base">Confirm EATALYFT</span>
                        </div>
                        <div className="h-10 w-10 bg-white/20 rounded-lg flex items-center justify-center z-20 backdrop-blur-sm">
                            <Car className="text-white animate-pulse" />
                        </div>
                        <div className="h-10 px-3 flex items-center justify-center z-20">
                            <span className="text-white/80 font-medium text-lg">₣{fare}</span>
                        </div>
                    </Button>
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
      libraries
  });

  if (loadError) {
      return (
          <div className="flex min-h-screen items-center justify-center">
              <p>Error loading maps. Please check your API key.</p>
          </div>
      );
  }

  if (!isLoaded) {
      return <LoadingSpinner />;
  }
  
  if (!apiKey) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4 text-center">
        <p>Google Maps API key is missing. Please add it to your environment variables to enable location services.</p>
      </div>
    );
  }

  return <RidePageContent />;
}
