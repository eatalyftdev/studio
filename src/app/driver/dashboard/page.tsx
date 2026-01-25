
'use client';
/**
 * Driver dashboard: uses canonical fields (status, lastSeen) and RTDB onDisconnect presence.
 * - starts RTDB presence when driver is present
 * - shows only publicToDrivers when driver profile is online && isAvailable === true
 * - uses transaction-safe acceptRide
 */

import React, { useEffect, useMemo, useState } from 'react';
import { query, collection, doc, runTransaction, serverTimestamp, getDoc } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { getDatabase, ref, onChildAdded, off, remove, set } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { sendRideAcceptedNotification } from '@/ai/flows/ride-status-flow';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';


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
  currentJobId?: string;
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
  const router = useRouter();

  const [availableRequests, setAvailableRequests] = useState<Ride[]>([]);

  const driverProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'drivers', user.uid);
  }, [firestore, user]);

  const { data: driver, isLoading: isDriverLoading } = useDoc<DriverProfile>(driverProfileRef);

  useEffect(() => {
    if (!rtdb || !firestore || !user || !driver) return;
    
    // Start RTDB presence which also updates Firestore
    const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'driver' });
    
    const isAvailable = driver.isOnline && driver.availability === 'available';
    const pendingRidesRef = ref(rtdb, 'pending_rides');
    
    let listener: any;

    if (isAvailable) {
      // Listen for new rides in RTDB
      listener = onChildAdded(pendingRidesRef, (snapshot) => {
          const newRide = { id: snapshot.key, ...snapshot.val() } as Ride;
          setAvailableRequests(prev => [newRide, ...prev]);
          // Play notification sound
          new Audio('/notification.mp3').play().catch(e => console.error("Audio play failed", e));
      });
    }

    // Cleanup RTDB listener and presence on unmount
    return () => {
      if (listener) {
        off(pendingRidesRef, 'child_added', listener);
      }
      stop();
    };

  }, [rtdb, firestore, user, driver]);

  async function acceptRide(ride: Ride) {
    if (!firestore || !user || !driverProfileRef || !driver || !rtdb) return;

    const rideRef = doc(firestore, 'rides', ride.id);
    const pendingRideRtdbRef = ref(rtdb, `pending_rides/${ride.id}`);
    const activeRideRtdbRef = ref(rtdb, `active_rides/${user.uid}/${ride.id}`);
    
    try {
        // Optimistically move the ride in RTDB to make it unavailable to others
        await set(activeRideRtdbRef, ride);
        await remove(pendingRideRtdbRef);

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
                assignedAt: serverTimestamp(),
            });

            tx.update(driverProfileRef, {
                availability: 'busy',
                currentJobId: ride.id,
                lastSeen: serverTimestamp(),
            });
        });
      
        setAvailableRequests(prev => prev.filter(r => r.id !== ride.id));
      
        // After transaction succeeds, send notification to the user
        await sendRideAcceptedNotification({
            userId: ride.userId,
            rideId: ride.id,
            driverName: driver.firstName
        });

        toast({ title: 'Ride accepted', description: 'You have been matched to the ride.' });
        router.push(`/driver/ride/${ride.id}`);

    } catch (err: any) {
        // If Firestore transaction fails, roll back RTDB
        await set(pendingRideRtdbRef, ride);
        await remove(activeRideRtdbRef);
        console.error("Failed to accept ride:", err);
        toast({ title: 'Could not accept ride', description: err?.message || String(err), variant: 'destructive' });
    }
  }

  const handleStatusChange = (isOnline: boolean) => {
    if (!driverProfileRef) return;
    const availability = isOnline ? 'available' : 'offline';
    setDocumentNonBlocking(driverProfileRef, { isOnline, availability, lastSeen: serverTimestamp() }, { merge: true });
    toast({
        title: `You are now ${availability}`,
    });
  };

  if (isUserLoading || isDriverLoading) return <LoadingSpinner />;
  
  if (driver?.currentJobId) {
      return (
          <div className="p-4 text-center">
              <p>You have an active ride.</p>
              <Button onClick={() => router.push(`/driver/ride/${driver.currentJobId}`)}>View Ride</Button>
          </div>
      )
  }

  return (
    <div>
      <button onClick={() => handleStatusChange(!driver?.isOnline)}>
        {driver?.isOnline ? 'Go Offline' : 'Go Online'}
      </button>
      {availableRequests.length > 0 ? (
        <div>
          <h3>Incoming Ride</h3>
          <pre>{JSON.stringify(availableRequests[0], null, 2)}</pre>
          <button onClick={() => acceptRide(availableRequests[0])}>Accept</button>
        </div>
      ) : (
        <div>No available rides</div>
      )}
    </div>
  );
}
