'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, useUser, useFirebaseApp } from '@/firebase';
import { collection, doc, serverTimestamp, writeBatch, increment, getDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { getDatabase, ref, set } from 'firebase/database';
import { assignRideToNearestDriver } from '@/ai/flows/new-ride-flow';
import { autoAssignParcel } from '@/ai/flows/auto-assign-flow';

interface RideRequestData {
    pickupCoords: { latitude: number; longitude: number };
    dropoffCoords: { latitude: number; longitude: number };
    pickupAddress: string;
    dropoffAddress: string;
    fare: number;
    distanceKm: number;
    etaMinutes: number;
    paymentMethod: string;
    serviceClass: string;
    promoId?: string;
    promoCode?: string;
    discount?: number;
}

interface ParcelRequestData {
    pickupCoords: { lat: number; lng: number };
    dropoffCoords: { lat: number; lng: number };
    pickupLocation: string;
    dropoffLocation: string;
    itemName: string;
    itemDescription?: string;
    packageSize: string;
    packageWeight: number;
    deliverySpeed: string;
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
      toast({ title: 'Auth Error', description: 'You must be logged in to book a ride.', variant: 'destructive' });
      return;
    }
    setIsBooking(true);
    
    try {
        const batch = writeBatch(firestore);
        const newRideRef = doc(collection(firestore, 'rides'));
        const chatRef = doc(collection(firestore, 'chats'));
        
        // 1. Initialize Communication Node
        batch.set(chatRef, {
            id: chatRef.id,
            participants: [user.uid], // Start with user, driver added on match
            lastMessage: null,
            createdAt: serverTimestamp(),
        });
        
        // 2. Define Initial Status Node
        // If cash, go straight to searching. If wallet, checkout first.
        const isCash = rideData.paymentMethod === 'cash';
        
        const fullRideData = {
            ...rideData,
            id: newRideRef.id,
            userId: user.uid,
            status: isCash ? 'searching' : 'pending_payment',
            paymentStatus: 'pending',
            publicToDrivers: isCash, 
            createdAt: serverTimestamp(),
            chatId: chatRef.id,
        };
        batch.set(newRideRef, fullRideData);
        
        await batch.commit();

        if (isCash) {
            // Write to RTDB for immediate driver discovery
            const rtdb = getDatabase(firebaseApp);
            await set(ref(rtdb, `pending_rides/${newRideRef.id}`), fullRideData);
            
            // Trigger background auto-assignment
            assignRideToNearestDriver({ rideId: newRideRef.id }).catch(console.error);
            
            toast({ title: "Mission Active", description: "Finding your pilot..." });
            router.push(`/ride/${newRideRef.id}`);
        } else {
            router.push(`/checkout?type=Ride&rideId=${newRideRef.id}&fare=${rideData.fare}`);
        }

    } catch (error: any) {
        console.error('Error requesting ride:', error);
        toast({ title: 'Booking Failed', description: error.message, variant: 'destructive' });
    } finally {
        setIsBooking(false);
    }
  };

  const requestParcel = async (parcelData: ParcelRequestData) => {
      if (!user || !firestore || !firebaseApp) {
        toast({ title: 'System Error', description: 'Firebase services unavailable.', variant: 'destructive' });
        return;
      }
      
      setIsBooking(true);

      try {
        const trackingId = `EAT${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
        const newParcelRef = doc(collection(firestore, 'parcels'));

        const fullParcelData = {
            ...parcelData,
            id: newParcelRef.id,
            trackingId,
            userId: user.uid,
            status: 'pending_payment',
            publicToAgents: false,
            createdAt: serverTimestamp(),
            orderType: 'parcel',
        };

        const batch = writeBatch(firestore);
        batch.set(newParcelRef, fullParcelData);
        await batch.commit();
        
        router.push(`/checkout?type=Parcel&parcelId=${newParcelRef.id}&fare=${parcelData.price}`);

      } catch (error: any) {
        console.error("Error creating parcel request:", error);
        toast({ title: "Dispatch Failed", description: error.message, variant: "destructive" });
      } finally {
          setIsBooking(false);
      }
  };

  return { isBooking, requestRide, requestParcel };
}
