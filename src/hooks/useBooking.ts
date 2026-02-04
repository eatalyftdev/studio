'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, useUser, useFirebaseApp } from '@/firebase';
import { collection, doc, serverTimestamp, writeBatch, increment } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { assignRideToNearestDriver } from '@/ai/flows/new-ride-flow';
import { autoAssignParcel } from '@/ai/flows/auto-assign-flow';
import { getDatabase, ref, set } from 'firebase/database';

interface RideRequestData {
    pickupCoords: { latitude: number; longitude: number };
    dropoffCoords: { latitude: number; longitude: number };
    pickupAddress: string;
    dropoffAddress: string;
    fare: number;
    distanceKm: number;
    etaMinutes: number;
    paymentMethod: string;
    promoId?: string;
    promoCode?: string;
    discount?: number;
}

interface ParcelRequestData {
    pickupCoords: { latitude: number; longitude: number };
    dropoffCoords: { latitude: number; longitude: number };
    pickupAddress: string;
    dropoffAddress: string;
    itemName: string;
    itemDescription?: string;
    packageSize: string;
    packageWeight: number;
    price: number;
    promoId?: string;
    promoCode?: string;
    discount?: number;
}

export function useBooking() {
  const { user } = useUser();
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const router = useRouter();
  const { toast } = useToast();
  const [isBooking, setIsBooking] = useState(false);

  const requestRide = async (rideData: RideRequestData) => {
    if (!user || !firestore) {
      toast({ title: 'You must be logged in to book a ride.', variant: 'destructive' });
      return;
    }
    setIsBooking(true);
    
    try {
        const batch = writeBatch(firestore);
        const newRideRef = doc(collection(firestore, 'rides'));
        const chatRef = doc(collection(firestore, 'chats'));
        
        batch.set(chatRef, {
            id: chatRef.id,
            participants: { [user.uid]: { name: user.displayName || 'User', avatarUrl: user.photoURL || '' } },
            lastMessage: null,
            createdAt: serverTimestamp(),
        });
        
        const fullRideData = {
            ...rideData,
            id: newRideRef.id,
            userId: user.uid,
            status: 'searching',
            publicToDrivers: true,
            createdAt: serverTimestamp(),
            chatId: chatRef.id,
        };
        batch.set(newRideRef, fullRideData);
        
        // Handle Promo Usage
        if (rideData.promoId) {
            const promoRef = doc(firestore, 'promo_codes', rideData.promoId);
            batch.update(promoRef, { usedCount: increment(1) });

            const usageId = `${rideData.promoId}_${user.uid}`;
            const usageRef = doc(firestore, 'promo_usage', usageId);
            batch.set(usageRef, {
                promoId: rideData.promoId,
                userId: user.uid,
                usedCount: increment(1),
                lastUsedAt: serverTimestamp()
            }, { merge: true });
        }

        // Also write to RTDB to trigger driver listeners
        const rtdb = getDatabase(firebaseApp);
        const pendingRideRtdbRef = ref(rtdb, `pending_rides/${newRideRef.id}`);
        await set(pendingRideRtdbRef, fullRideData);

        await batch.commit();
        
        // This can be triggered in the background
        assignRideToNearestDriver({ rideId: newRideRef.id }).catch(console.error);

        router.push(`/ride/${newRideRef.id}`);

    } catch (error: any) {
        console.error('Error requesting ride:', error);
        toast({ title: 'Booking Failed', description: error.message, variant: 'destructive' });
    } finally {
        setIsBooking(false);
    }
  };

  const requestParcel = async (parcelData: ParcelRequestData) => {
      if (!user || !firestore) {
        toast({ title: 'You must be logged in to send a parcel.', variant: 'destructive' });
        return;
      }
      setIsBooking(true);

      const trackingId = `EATALYFT${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      const newParcelRef = doc(collection(firestore, 'parcels'));

      const fullParcelData = {
        ...parcelData,
        id: newParcelRef.id,
        trackingId,
        userId: user.uid,
        status: 'requested',
        publicToAgents: true,
        createdAt: serverTimestamp(),
      };

      try {
        const batch = writeBatch(firestore);
        batch.set(newParcelRef, fullParcelData);

        // Handle Promo Usage
        if (parcelData.promoId) {
            const promoRef = doc(firestore, 'promo_codes', parcelData.promoId);
            batch.update(promoRef, { usedCount: increment(1) });

            const usageId = `${parcelData.promoId}_${user.uid}`;
            const usageRef = doc(firestore, 'promo_usage', usageId);
            batch.set(usageRef, {
                promoId: parcelData.promoId,
                userId: user.uid,
                usedCount: increment(1),
                lastUsedAt: serverTimestamp()
            }, { merge: true });
        }

        // Write to RTDB to trigger agent listeners
        const rtdb = getDatabase(firebaseApp);
        const pendingParcelRtdbRef = ref(rtdb, `pending_parcels/${newParcelRef.id}`);
        await set(pendingParcelRtdbRef, fullParcelData);
        
        await batch.commit();
        
        toast({ title: "Request Sent!", description: "We are finding a courier for your parcel." });
        
        // This can be triggered in the background
        autoAssignParcel({ parcelId: newParcelRef.id }).catch(console.error);

        router.push(`/parcel/${newParcelRef.id}`);

      } catch (error: any) {
        console.error("Error creating parcel request:", error);
        toast({ title: "Request Failed", description: error.message, variant: "destructive" });
      } finally {
          setIsBooking(false);
      }
  };

  return { isBooking, requestRide, requestParcel };
}
