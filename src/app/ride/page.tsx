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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Car, Briefcase, Users, Gem } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import BottomNav from '@/components/bottom-nav';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { LocationInput } from '@/components/location-input';
import { useLoadScript } from '@react-google-maps/api';
import { Label } from '@/components/ui/label';

const formSchema = z.object({
  pickupLocation: z.string().min(1, 'Pickup location is required.'),
  dropoffLocation: z.string().min(1, 'Dropoff location is required.'),
  rideClass: z.string(),
});

type RideFormValue = z.infer<typeof formSchema>;

const rideClasses = [
  { id: 'lyftgo', name: 'LyftGo', pricePerKm: 600, icon: Car, description: "Affordable, everyday rides" },
  { id: 'comfort', name: 'Comfort', pricePerKm: 1000, icon: Briefcase, description: "Newer cars with extra legroom" },
  { id: 'xl', name: 'LyftGo XL', pricePerKm: 1300, icon: Users, description: "Affordable rides for groups up to 6" },
  { id: 'luxury', name: 'Luxury', pricePerKm: 2000, icon: Gem, description: "Premium rides with professional drivers" },
];

function RidePageContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [estimatedDistance, setEstimatedDistance] = useState(0);

  const form = useForm<RideFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      pickupLocation: '',
      dropoffLocation: '',
      rideClass: 'lyftgo',
    },
  });

  const selectedRideClassId = form.watch('rideClass');
  const pickupValue = form.watch('pickupLocation');
  const dropoffValue = form.watch('dropoffLocation');

  const fare = useMemo(() => {
    const rideClass = rideClasses.find(rc => rc.id === selectedRideClassId);
    if (!rideClass || estimatedDistance === 0) return 0;
    return Math.round((rideClass.pricePerKm / 100) * estimatedDistance);
  }, [selectedRideClassId, estimatedDistance]);
  
  useEffect(() => {
    if (pickupValue && dropoffValue) {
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
    <div className="flex min-h-screen flex-col bg-background">
      <main className="flex-1 p-4 md:p-8 lg:p-12 pb-24">
        <div className="container mx-auto">
          <Card className="max-w-xl mx-auto">
            <CardHeader>
              <CardTitle className="text-3xl font-bold font-headline text-center">Book a Ride</CardTitle>
              <CardDescription className="text-center">Enter your destination to see available rides.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="pickupLocation"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-medium">Pickup Location</FormLabel>
                        <FormControl>
                          <LocationInput
                            placeholder="Enter pickup address"
                            onPlaceSelect={(place) => {
                              field.onChange(place?.formatted_address || '');
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="dropoffLocation"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-medium">Dropoff Location</FormLabel>
                        <FormControl>
                          <LocationInput
                            placeholder="Enter dropoff address"
                            onPlaceSelect={(place) => {
                              field.onChange(place?.formatted_address || '');
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="rideClass"
                    render={({ field }) => (
                      <FormItem className="space-y-3">
                        <FormLabel>Choose a ride:</FormLabel>
                        <FormControl>
                          <RadioGroup
                            onValueChange={field.onChange}
                            defaultValue={field.value}
                            className="grid grid-cols-1 gap-4"
                          >
                            {rideClasses.map((ride) => (
                              <FormItem key={ride.id}>
                                <FormControl>
                                  <RadioGroupItem value={ride.id} id={ride.id} className="sr-only" />
                                </FormControl>
                                <Label
                                  htmlFor={ride.id}
                                  className={cn(
                                    "flex items-center justify-between rounded-lg border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground cursor-pointer",
                                    field.value === ride.id && "border-primary"
                                  )}
                                >
                                  <div className="flex items-center gap-4">
                                     <ride.icon className="h-8 w-8 text-primary" />
                                     <div>
                                      <span className="font-bold block">{ride.name}</span>
                                      <span className="text-sm text-muted-foreground">{ride.description}</span>
                                     </div>
                                  </div>
                                  <span className="font-bold text-lg">
                                      ₣{Math.round((ride.pricePerKm / 100) * estimatedDistance)}
                                  </span>
                                </Label>
                              </FormItem>
                            ))}
                          </RadioGroup>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Button type="submit" className="w-full" size="lg" disabled={loading || estimatedDistance === 0}>
                    {loading ? 'Requesting...' : `Request ${rideClasses.find(rc => rc.id === selectedRideClassId)?.name || 'Ride'}`}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </div>
      </main>
      <BottomNav />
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
      <div className="flex min-h-screen items-center justify-center">
        <p>Google Maps API key is missing. Please add it to your environment variables.</p>
      </div>
    );
  }

  return <RidePageContent />;
}
