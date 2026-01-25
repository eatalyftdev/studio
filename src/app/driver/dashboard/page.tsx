
'use client';
/**
 * Driver dashboard: uses canonical fields (status, lastSeen) and RTDB onDisconnect presence.
 * - starts RTDB presence when driver is present
 * - shows public rides only when driver.status === 'online' && isAvailable === true
 * - uses transaction-safe acceptRide
 */

import React, { useEffect, useMemo } from 'react';
import { query, collection, where, orderBy, limit, doc, runTransaction } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useCollection, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { getDatabase } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { format, subDays, isToday } from 'date-fns';
import {
  ChartContainer,
} from '@/components/ui/chart';
import { sendRideAcceptedNotification } from '@/ai/flows/ride-status-flow';
import { PlaceHolderImages } from '@/lib/placeholder-images';

const driverPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');
const vehicleImageRed = PlaceHolderImages.find(p => p.id === 'vehicle-image-red');

type DriverProfile = {
  id: string;
  firstName: string;
  lastName: string;
  isVerified: boolean;
  isOnline: boolean;
  availability: 'available' | 'busy' | 'offline';
  rating: number;
  vehicleDetails: {
    model: string;
    licensePlate: string;
  };
  photoUrl?: string;
};

type Ride = {
    id: string;
    userId: string;
    pickupAddress: string;
    dropoffAddress: string;
    fare: number;
    userName?: string;
    userPhoto?: string;
    status: 'searching' | 'matched' | 'driver_arriving' | 'in_progress' | 'completed' | 'cancelled' | 'paid';
    createdAt: {
        toDate: () => Date;
    };
};

export default function DriverDashboardPage() {
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();

  const driverProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'drivers', user.uid);
  }, [firestore, user]);

  const { data: driver, isLoading: isDriverLoading } = useDoc<DriverProfile>(driverProfileRef);

  const rideRequestQuery = useMemoFirebase(() => {
    if (!firestore || !user || !driver) return null;
    const isOnlineCanonical = driver.isOnline;
    const isAvailableLegacy = driver.availability === 'available';
    if (!isOnlineCanonical || !isAvailableLegacy) return null;
    return query(collection(firestore, 'rides'), where('publicToDrivers', '==', true), orderBy('createdAt', 'desc'), limit(1));
  }, [firestore, user, driver]);

  const { data: rideRequests } = useCollection(rideRequestQuery);

  useEffect(() => {
    if (!rtdb || !firestore || !user || !driver) return;
    const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'driver' });
    return () => stop();
  }, [rtdb, firestore, user, driver]);

  async function acceptRide(ride: any) {
    if (!firestore || !user || !driverProfileRef || !driver) return;
    const rideRef = doc(firestore, 'rides', ride.id);
    const driverRef = driverProfileRef;
    try {
      await runTransaction(firestore, async (tx) => {
        const rideSnap = await tx.get(rideRef);
        if (!rideSnap.exists()) throw new Error('Ride not found');
        const rideData = rideSnap.data();
        if (rideData.status !== 'searching' || rideData.driverId) {
          throw new Error('Ride no longer available');
        }

        tx.update(rideRef, {
          driverId: user.uid,
          status: 'matched',
          publicToDrivers: false,
          assignedAt: new Date(),
        });

        tx.update(driverRef, {
          availability: 'busy',
          currentJobId: ride.id,
          lastSeen: new Date(),
        });
      });
      
      // After transaction succeeds, send notification to the user
      await sendRideAcceptedNotification({
        userId: ride.userId,
        rideId: ride.id,
        driverName: driver.firstName
      });


      toast({ title: 'Ride accepted', description: 'You have been matched to the ride.' });
    } catch (err: any) {
      toast({ title: 'Could not accept ride', description: err?.message || String(err), variant: 'destructive' });
    }
  }

  if (isUserLoading || isDriverLoading) return <LoadingSpinner />;

  return (
    <div>
      {rideRequests && rideRequests.length > 0 ? (
        <div>
          <h3>Incoming Ride</h3>
          <pre>{JSON.stringify(rideRequests[0], null, 2)}</pre>
          <button onClick={() => acceptRide(rideRequests[0])}>Accept</button>
        </div>
      ) : (
        <div>No available rides</div>
      )}
    </div>
  );
}
