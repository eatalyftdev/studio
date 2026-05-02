'use client';

/**
 * @fileOverview Universal Mission Dispatch Hook — Offline-First Edition.
 *
 * Orchestrates secure handshakes for Mobility (Rides) and Logistics (Parcels).
 * When the device is offline OR a network error occurs, the action is stored in
 * the IndexedDB offline queue (never lost). The sync engine replays it
 * automatically when connectivity is restored.
 *
 * Idempotency: every queued action carries a `X-Client-Reference` UUID so the
 * backend can safely deduplicate replayed requests.
 */

import { apiClient } from '@/lib/api-client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { addToQueue } from '@/lib/offline-queue';
import { syncQueue } from '@/lib/sync-engine';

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
    routeDistanceMeters?: number;
    routeDurationSeconds?: number;
    routePolyline?: string;
    distanceFareXAF?: number;
    baseFareXAF?: number;
}

function isNetworkError(err: unknown): boolean {
    if (!(err instanceof Error)) return false;
    const msg = err.message.toLowerCase();
    return (
        msg.includes('failed to fetch') ||
        msg.includes('networkerror') ||
        msg.includes('network request failed') ||
        msg.includes('load failed') ||
        msg.includes('aborted') ||
        msg.includes('timeout')
    );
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

    // ── Offline path ──────────────────────────────────────────────
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await addToQueue(
        'ride',
        '/api/rides/request',
        { ...rideData, userId: user.uid } as Record<string, unknown>,
        `Ride → ${rideData.dropoffAddress.split(',')[0]}`,
      );
      toast({
        title: '📡 Mission Queued',
        description: 'No connection detected. Your ride will be dispatched when you\'re back online.',
      });
      return;
    }
    // ─────────────────────────────────────────────────────────────

    setIsBooking(true);

    try {
        const token = await user.getIdToken();
        const response = await apiClient('/api/rides/request', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify(rideData),
        });

        const result = await response.json();

        if (response.ok) {
            toast({ title: 'Mission Transmitted', description: 'The cluster is ranking nearest available pilots.' });
            router.push(`/ride/${result.rideId}`);
        } else {
            throw new Error(result.message || (result as { error?: string }).error || 'Ecosystem Rejection: Could not initialize mobility mission.');
        }
    } catch (error) {
        if (isNetworkError(error)) {
            await addToQueue(
                'ride',
                '/api/rides/request',
                { ...rideData, userId: user.uid } as Record<string, unknown>,
                `Ride → ${rideData.dropoffAddress.split(',')[0]}`,
            );
            toast({
                title: '📡 Mission Queued for Retry',
                description: 'Network hiccup detected. Will auto-dispatch when signal returns.',
            });
        } else {
            toast({ title: 'Dispatch Failed', description: (error as Error).message, variant: 'destructive' });
        }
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

    // ── Offline path ──────────────────────────────────────────────
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await addToQueue(
        'parcel',
        '/api/services/parcel/create',
        { ...parcelData, userId: user.uid } as Record<string, unknown>,
        `Parcel → ${parcelData.dropoffLocation.split(',')[0]}`,
      );
      toast({
        title: '📦 Manifest Queued',
        description: 'No connection. Your parcel manifest will sync when you\'re back online.',
      });
      return null;
    }
    // ─────────────────────────────────────────────────────────────

    setIsBooking(true);

    try {
        const token = await user.getIdToken();
        const response = await apiClient('/api/services/parcel/create', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify({ ...parcelData, userId: user.uid }),
        });

        const result = await response.json();

        if (response.ok) {
            if (navigate) {
                toast({ title: 'Manifest Initialized', description: `Tracking Node #${result.trackingId} is live.` });
                router.push(`/parcel/${result.id}`);
            }
            return result;
        } else {
            throw new Error(result.message || (result as { error?: string }).error || 'Logistics Node Rejection: Could not sync manifest.');
        }
    } catch (error) {
        if (isNetworkError(error)) {
            await addToQueue(
                'parcel',
                '/api/services/parcel/create',
                { ...parcelData, userId: user.uid } as Record<string, unknown>,
                `Parcel → ${parcelData.dropoffLocation.split(',')[0]}`,
            );
            toast({
                title: '📦 Manifest Queued for Retry',
                description: 'Network hiccup. Will auto-sync when signal returns.',
            });
        } else {
            toast({ title: 'Sync Failed', description: (error as Error).message, variant: 'destructive' });
        }
        return null;
    } finally {
        setIsBooking(false);
    }
  };

  return { isBooking, requestRide, requestParcel };
}

/**
 * Manually trigger a queue flush — useful for wallet, food, and other pages
 * that manage their own fetch calls but want to expose offline queuing.
 *
 * Usage:
 *   const { queueAction } = useOfflineBooking();
 *   queueAction('food', '/api/food/order', payload, 'Food Order — Mama Put');
 */
export function useOfflineBooking() {
  const { user } = useUser();
  const { toast } = useToast();

  const queueAction = async (
    type: 'ride' | 'food' | 'parcel' | 'wallet',
    endpoint: string,
    payload: Record<string, unknown>,
    label: string,
  ) => {
    const action = await addToQueue(type, endpoint, { ...payload, _uid: user?.uid }, label);
    toast({
      title: '📡 Action Queued',
      description: `${label} will be sent when your connection returns.`,
    });
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      syncQueue();
    }
    return action;
  };

  return { queueAction };
}
