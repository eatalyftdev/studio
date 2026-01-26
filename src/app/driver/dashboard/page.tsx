
'use client';
/**
 * Driver dashboard: uses canonical fields (status, lastSeen) and RTDB onDisconnect presence.
 * - starts RTDB presence when driver is present
 * - shows only public rides only when driver.status === 'online'
 * - uses transaction-safe acceptRide
 */

import React, { useEffect, useMemo, useState } from 'react';
import { query, collection, doc, runTransaction, serverTimestamp, getDoc } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { getDatabase, ref, onChildAdded, off, remove, set } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { sendRideAcceptedNotification } from '@/ai/flows/ride-status-flow';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Bell, CheckCircle, Clock, DollarSign, MapPin, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';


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
    pickupLocation: string;
    dropoffLocation: string;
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
  const [presenceStopper, setPresenceStopper] = useState<(() => void) | null>(null);

  const driverProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'drivers', user.uid);
  }, [firestore, user]);

  const { data: driver, isLoading: isDriverLoading } = useDoc<DriverProfile>(driverProfileRef);
  
  // Effect to manage presence connection based on driver's online status
  useEffect(() => {
    if (!driver || !rtdb || !firestore || !user) return;

    if (driver.isOnline && !presenceStopper) {
      const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'driver' });
      setPresenceStopper(() => stop);
    } else if (!driver.isOnline && presenceStopper) {
      presenceStopper();
      setPresenceStopper(null);
    }
    
    // Cleanup on unmount
    return () => {
      if (presenceStopper) {
        presenceStopper();
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driver?.isOnline, rtdb, firestore, user]);


  // Effect to listen for new rides when online
  useEffect(() => {
    if (!rtdb || !driver?.isOnline) {
      setAvailableRequests([]); // Clear requests when offline
      return;
    }

    const pendingRidesRef = ref(rtdb, 'pending_rides');
    const listener = onChildAdded(pendingRidesRef, (snapshot) => {
      const newRide = { id: snapshot.key, ...snapshot.val() } as Ride;
      setAvailableRequests((prev) => [newRide, ...prev.filter(r => r.id !== newRide.id)]);
      new Audio('/notification.mp3').play().catch(e => console.error("Audio play failed", e));
    });

    return () => {
      off(pendingRidesRef, 'child_added', listener);
    };
  }, [rtdb, driver?.isOnline]);

  const handleStatusChange = (isOnline: boolean) => {
    if (!driverProfileRef) return;
    const availability = isOnline ? 'available' : 'offline';
    // This write triggers the useDoc hook to update `driver`, which in turn triggers the presence useEffect
    runTransaction(firestore, async (tx) => {
      tx.update(driverProfileRef, { isOnline, availability, lastSeen: serverTimestamp() });
    }).then(() => {
      toast({ title: `You are now ${availability}` });
    }).catch((err) => {
      console.error("Failed to update status:", err);
      toast({ title: 'Status update failed', variant: 'destructive' });
    });
  };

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

  
  const currentRequest = useMemo(() => availableRequests.length > 0 ? availableRequests[0] : null, [availableRequests]);

  if (isUserLoading || isDriverLoading) return <LoadingSpinner />;
  
  if (driver?.currentJobId) {
      return (
          <div className="flex flex-col items-center justify-center min-h-screen text-center p-4">
              <p className="text-lg mb-4">You have an active ride.</p>
              <Button onClick={() => router.push(`/driver/ride/${driver.currentJobId}`)}>View Active Ride</Button>
          </div>
      )
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col pb-20">
        <header className="sticky top-0 z-20 flex items-center bg-background-light dark:bg-background-dark p-4 pb-2 justify-between border-b border-surface-highlight/20 backdrop-blur-md bg-opacity-90 dark:bg-opacity-90">
            <div className="flex items-center gap-3">
                <div className="relative">
                    <Avatar className="size-10 border-2 border-primary">
                        <AvatarImage src={driver?.photoUrl || driverPortrait?.imageUrl} />
                        <AvatarFallback>{driver?.firstName?.[0]}</AvatarFallback>
                    </Avatar>
                    <div className="absolute bottom-0 right-0 size-3 bg-green-500 rounded-full border-2 border-background-dark"></div>
                </div>
                <div className="flex flex-col">
                    <h2 className="text-lg font-bold leading-tight tracking-tight">Hello, {driver?.firstName || 'Driver'}</h2>
                    <span className="text-xs text-white/60 font-medium">Pro Driver • {driver?.rating.toFixed(1) || 'N/A'} <span className="material-symbols-outlined text-yellow-500 text-[10px] align-middle">star</span></span>
                </div>
            </div>
            <div className="flex items-center justify-end">
                <button className="flex items-center justify-center rounded-full size-10 bg-surface-highlight hover:bg-surface-highlight/80 transition-colors text-white relative">
                    <Bell />
                    <span className="absolute top-2 right-2 size-2 bg-primary rounded-full"></span>
                </button>
            </div>
        </header>
        
        <div className="px-4 pt-4 pb-2">
            <div className="flex flex-col gap-4 rounded-xl border border-surface-highlight bg-surface-dark p-5 shadow-lg relative overflow-hidden">
                <div className="absolute -right-10 -top-10 w-32 h-32 bg-primary/10 rounded-full blur-2xl pointer-events-none"></div>
                <div className="flex items-center justify-between z-10">
                    <div className="flex flex-col gap-1">
                        <p className="text-white text-lg font-bold leading-tight">{driver?.isOnline ? 'You are Online' : 'You are Offline'}</p>
                        <p className="text-white/60 text-sm font-normal">{driver?.isOnline ? 'Looking for rides nearby...' : 'Go online to receive requests.'}</p>
                    </div>
                    <Switch checked={driver?.isOnline || false} onCheckedChange={handleStatusChange} />
                </div>
            </div>
        </div>

        {currentRequest ? (
            <div className="px-4 py-2">
                <h3 className="text-white/80 text-sm font-bold uppercase tracking-wider mb-3 ml-1">Current Request</h3>
                <div className="rounded-xl bg-gradient-to-br from-surface-highlight to-surface-dark border border-surface-highlight/50 p-5 shadow-xl">
                    <div className="flex justify-between items-start mb-4">
                        <div className="flex gap-3 items-center">
                             <div className="bg-white/10 p-2 rounded-lg">
                                <span className="material-symbols-outlined text-white">local_taxi</span>
                            </div>
                            <div>
                                <p className="font-bold text-lg">LyftGo</p>
                                <p className="text-xs text-white/50">4 min away</p>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-2xl font-display font-bold text-white">₣{currentRequest.fare.toFixed(2)}</p>
                            <p className="text-xs text-white/50">Est. Fare</p>
                        </div>
                    </div>
                    <div className="space-y-4 relative">
                        <div className="absolute left-[11px] top-3 bottom-8 w-0.5 bg-white/10 border-l border-dashed border-white/20 h-[40px]"></div>
                        <div className="flex gap-3 items-center">
                            <div className="size-6 rounded-full border-2 border-primary bg-transparent shrink-0"></div>
                            <div className="flex-1">
                                <p className="text-xs text-white/50">Pickup</p>
                                <p className="font-medium text-sm truncate">{currentRequest.pickupLocation}</p>
                            </div>
                        </div>
                        <div className="flex gap-3 items-center">
                            <div className="size-6 rounded-full bg-primary flex items-center justify-center shrink-0">
                                <div className="size-2 bg-white rounded-full"></div>
                            </div>
                            <div className="flex-1">
                                <p className="text-xs text-white/50">Dropoff</p>
                                <p className="font-medium text-sm truncate">{currentRequest.dropoffLocation}</p>
                            </div>
                        </div>
                    </div>
                    <div className="flex gap-3 mt-6">
                        <Button variant="ghost" onClick={() => setAvailableRequests(prev => prev.slice(1))} className="flex-1 py-3 rounded-lg bg-white/5 text-white font-bold text-sm hover:bg-white/10 transition">Decline</Button>
                        <Button onClick={() => acceptRide(currentRequest)} className="flex-[2] py-3 rounded-lg bg-primary text-white font-bold text-sm shadow-[0_0_15px_rgba(242,13,13,0.4)] hover:shadow-[0_0_20px_rgba(242,13,13,0.6)] transition">Accept Ride</Button>
                    </div>
                </div>
            </div>
        ) : (
             <div className="px-4 py-2 text-center text-white/40 mt-16">
                <p>No new ride requests right now.</p>
            </div>
        )}

    </div>
  );
}
