'use client';

import { apiClient } from '@/lib/api-client';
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
    // Live route metadata (Google Directions API). Optional so legacy
    // callers continue to work; populated by the ride booking page when both
    // pickup + dropoff coordinates are set, and consumed by the live tracking
    // map at /ride/[rideId] to render the planned route without re-routing.
    routeDistanceMeters?: number;
    routeDurationSeconds?: number;
    routePolyline?: string;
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
    // Live route metadata (Google Directions API). Optional so legacy
    // callers continue to work; populated by the parcel page when both
    // pickup + dropoff coordinates are set.
    routeDistanceMeters?: number;
    routeDurationSeconds?: number;
    routePolyline?: string;
    distanceFareXAF?: number;
    baseFareXAF?: number;
}

/**
 * @fileOverview Universal Mission Dispatch Hook.
 * Orchestrates secure handshakes for both Mobility (Rides) and Logistics (Parcels).
 * Synchronized with the EataSync API Registry.
 */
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
        const token = await user.getIdToken();
        const response = await apiClient('/api/rides/request', {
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
            throw new Error(result.message || (result as { error?: string }).error || "Ecosystem Rejection: Could not initialize mobility mission.");
        }
    } catch (error) {
        toast({ title: 'Dispatch Failed', description: (error as Error).message, variant: 'destructive' });
    } finally {
        setIsBooking(false);
    }
  };

  /**
   * Dispatches a parcel manifest to the Logistics Authority.
   * When navigate=false, returns the result object instead of redirecting.
   */
  const requestParcel = async (parcelData: ParcelRequestData, navigate = true): Promise<{ id: string; trackingId: string } | null> => {
    if (!user) {
      toast({ title: 'Authentication Required', variant: 'destructive' });
      return null;
    }
    setIsBooking(true);

    try {
        const token = await user.getIdToken();
        const response = await apiClient('/api/services/parcel/create', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ ...parcelData, userId: user.uid }),
        });

        const result = await response.json();

        if (response.ok) {
            if (navigate) {
                toast({ title: "Manifest Initialized", description: `Tracking Node #${result.trackingId} is live.` });
                router.push(`/parcel/${result.id}`);
            }
            return result;
        } else {
            throw new Error(result.message || (result as { error?: string }).error || "Logistics Node Rejection: Could not sync manifest.");
        }
    } catch (error) {
        toast({ title: 'Sync Failed', description: (error as Error).message, variant: 'destructive' });
        return null;
    } finally {
        setIsBooking(false);
    }
  };

  return { isBooking, requestRide, requestParcel };
}
