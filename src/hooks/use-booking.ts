'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { requestRideAction } from '@/ai/flows/new-ride-flow';

interface RideRequestData {
    pickupCoords: { latitude: number; longitude: number };
    dropoffCoords: { latitude: number; longitude: number };
    pickupAddress: string;
    dropoffAddress: string;
    fare: number;
    distanceKm: number;
    etaMinutes: number;
    paymentMethod: 'wallet' | 'cash';
    serviceClass: string;
}

export function useBooking() {
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();
  const [isBooking, setIsBooking] = useState(false);

  const requestRide = async (rideData: RideRequestData) => {
    if (!user) {
      toast({ title: 'Authentication Required', variant: 'destructive' });
      return;
    }
    setIsBooking(true);
    
    try {
        // Handover to the server-side Matching Authority
        const result = await requestRideAction({
            ...rideData,
            userId: user.uid
        });

        if (result.success) {
            toast({ title: "Mission Transmitted", description: "Finding your pilot..." });
            router.push(`/ride/${result.rideId}`);
        } else {
            throw new Error(result.error);
        }
    } catch (error: any) {
        toast({ title: 'Dispatch Failed', description: error.message, variant: 'destructive' });
    } finally {
        setIsBooking(false);
    }
  };

  return { isBooking, requestRide };
}
