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

interface ParcelRequestData {
    pickupLocation: string;
    dropoffLocation: string;
    pickupCoords: { lat: number; lng: number };
    dropoffCoords: { lat: number; lng: number };
    packageSize: string;
    packageWeight: number;
    deliverySpeed: string;
    itemName: string;
    price: number;
    promoId?: string;
    promoCode?: string;
    discount?: number;
}

/**
 * @fileOverview Universal Mission Dispatch Hook.
 * Orchestrates secure handshakes for both Mobility (Rides) and Logistics (Parcels).
 */
export function useBooking() {
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();
  const [isBooking, setIsBooking] = useState(false);

  const rideApiBase = '/api/rides';
  const parcelApiBase = '/api/services/parcel';

  /**
   * Dispatches a ride manifest to the Matching Authority.
   */
  const requestRide = async (rideData: RideRequestData) => {
    if (!user) {
      toast({ title: 'Authentication Required', variant: 'destructive' });
      return;
    }
    setIsBooking(true);
    
    try {
        const token = await user.getIdToken();
        const response = await fetch(`${rideApiBase}/request`, {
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
            throw new Error(result.message || "Ecosystem Rejection: Could not initialize mobility mission.");
        }
    } catch (error: any) {
        toast({ title: 'Dispatch Failed', description: error.message, variant: 'destructive' });
    } finally {
        setIsBooking(false);
    }
  };

  /**
   * Dispatches a parcel manifest to the Logistics Authority.
   */
  const requestParcel = async (parcelData: ParcelRequestData) => {
    if (!user) {
      toast({ title: 'Authentication Required', variant: 'destructive' });
      return;
    }
    setIsBooking(true);

    try {
        const token = await user.getIdToken();
        const response = await fetch(`${parcelApiBase}/create`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ ...parcelData, userId: user.uid }),
        });

        const result = await response.json();

        if (response.ok) {
            toast({ title: "Manifest Initialized", description: `Tracking Node #${result.trackingId} is live.` });
            router.push(`/parcel/${result.id}`);
        } else {
            throw new Error(result.message || "Logistics Node Rejection: Could not sync manifest.");
        }
    } catch (error: any) {
        toast({ title: 'Sync Failed', description: error.message, variant: 'destructive' });
    } finally {
        setIsBooking(false);
    }
  };

  return { isBooking, requestRide, requestParcel };
}
