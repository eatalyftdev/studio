'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, useUser, useFirebaseApp } from '@/firebase';
import { collection, doc, serverTimestamp, writeBatch, increment, getDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { assignRideToNearestDriver } from '@/ai/flows/new-ride-flow';
import { autoAssignParcel } from '@/ai/flows/auto-assign-flow';
import { sendNewDeliveryNotification } from '@/ai/flows/new-delivery-flow';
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
        
        if (rideData.promoId) {
            const promoRef = doc(firestore, 'promo_codes', rideData.promoId);
            batch.update(promoRef, { usedCount: increment(1) });
            const usageRef = doc(firestore, 'promo_usage', `${rideData.promoId}_${user.uid}`);
            batch.set(usageRef, { promoId: rideData.promoId, userId: user.uid, usedCount: increment(1), lastUsedAt: serverTimestamp() }, { merge: true });
        }

        const rtdb = getDatabase(firebaseApp);
        const pendingRideRtdbRef = ref(rtdb, `pending_rides/${newRideRef.id}`);
        await set(pendingRideRtdbRef, fullRideData);

        await batch.commit();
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
      if (!user || !firestore || !firebaseApp) {
        toast({ title: 'System Error', description: 'Firebase services unavailable.', variant: 'destructive' });
        return;
      }
      
      setIsBooking(true);

      try {
        // 1. Validate Wallet Balance
        const walletRef = doc(firestore, 'wallets', user.uid);
        const walletSnap = await getDoc(walletRef);
        const balance = walletSnap.exists() ? walletSnap.data().balance : 0;

        if (balance < parcelData.price) {
            toast({ variant: 'destructive', title: 'Insufficient Balance', description: 'Please top up your wallet to dispatch this parcel.' });
            setIsBooking(false);
            return;
        }

        const batch = writeBatch(firestore);
        const trackingId = `EAT${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
        const newParcelRef = doc(collection(firestore, 'parcels'));

        const fullParcelData = {
            ...parcelData,
            id: newParcelRef.id,
            trackingId,
            userId: user.uid,
            status: 'requested',
            publicToAgents: true,
            createdAt: serverTimestamp(),
            orderType: 'parcel',
        };

        // 2. Debit Wallet & Create Transaction
        batch.update(walletRef, { 
            balance: increment(-parcelData.price),
            updatedAt: serverTimestamp()
        });

        const txRef = doc(collection(firestore, 'users', user.uid, 'transactions'));
        batch.set(txRef, {
            id: txRef.id,
            userId: user.uid,
            amount: parcelData.price,
            type: 'debit',
            status: 'completed',
            serviceType: 'Logistics',
            details: `Dispatch Parcel #${trackingId}`,
            transactionDate: serverTimestamp(),
        });

        // 3. Handle Promo Usage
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

        // 4. Save Parcel
        batch.set(newParcelRef, fullParcelData);

        // 5. Write to RTDB for immediate agent visibility
        const rtdb = getDatabase(firebaseApp);
        const pendingParcelRtdbRef = ref(rtdb, `pending_parcels/${newParcelRef.id}`);
        await set(pendingParcelRtdbRef, {
            ...fullParcelData,
            userName: user.displayName || 'Customer',
            createdAt: Date.now()
        });

        await batch.commit();
        
        toast({ title: "Mission Dispatched", description: "Finding your courier now." });

        // 6. Broadcast via FCM & Auto-Assign
        sendNewDeliveryNotification({ orderId: newParcelRef.id, orderType: 'Parcel' }).catch(console.error);
        autoAssignParcel({ parcelId: newParcelRef.id }).catch(console.error);

        router.push(`/parcel/${newParcelRef.id}`);

      } catch (error: any) {
        console.error("Error creating parcel request:", error);
        toast({ title: "Dispatch Failed", description: error.message, variant: "destructive" });
      } finally {
          setIsBooking(false);
      }
  };

  return { isBooking, requestRide, requestParcel };
}
