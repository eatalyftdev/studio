
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';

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
    promoId?: string;
    promoCode?: string;
    discount?: number;
}

/**
 * @fileOverview Universal Ride Booking Hook.
 * Synchronizes client mission requests with the Authority node (Railway or local).
 */
export function useBooking() {
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();
  const [isBooking, setIsBooking] = useState(false);

  // Determine the Authority Node URL (External Railway or Internal NextJS Proxy)
  const apiBase = process.env.NEXT_PUBLIC_RIDE_API || '/api/rides';

  const requestRide = async (rideData: RideRequestData) => {
    if (!user) {
      toast({ title: 'Authentication Required', variant: 'destructive' });
      return;
    }
    setIsBooking(true);
    
    try {
        // 1. Retrieve the privileged Firebase ID token for the Authority Handshake
        const token = await user.getIdToken();

        // 2. Dispatch mission manifest to the Matching Authority
        const response = await fetch(`${apiBase}/request`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(rideData),
        });

        const result = await response.json();

        if (response.ok) {
            toast({ title: "Mission Transmitted", description: "The cluster is ranking nearest available pilots." });
            router.push(`/ride/${result.rideId}`);
        } else {
            throw new Error(result.error || result.message || "Ecosystem Rejection: Could not initialize mission.");
        }
    } catch (error: any) {
        console.error("[EataSync] Ride Request Failure:", error);
        toast({ title: 'Dispatch Failed', description: error.message, variant: 'destructive' });
    } finally {
        setIsBooking(false);
    }
  };

  return { isBooking, requestRide };
}
