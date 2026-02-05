'use client';

import { useState } from 'react';
import { useFirestore, useUser } from '@/firebase';
import { doc, runTransaction } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { sendRideAcceptedNotification } from '@/ai/flows/ride-status-flow';
import { completeRide, startRide } from '@/ai/flows/new-ride-flow';

type Ride = {
  id: string;
  userId: string;
};

type Driver = {
    id: string;
    firstName: string;
};

export function useDriverActions() {
    const { user: driverUser } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isActionLoading, setIsActionLoading] = useState(false);

    const acceptRide = async (ride: Ride, driver: Driver) => {
        if (!firestore || !driverUser) return;
        setIsActionLoading(true);

        const rideRef = doc(firestore, 'rides', ride.id);
        const driverRef = doc(firestore, 'drivers', driverUser.uid);

        try {
            await runTransaction(firestore, async (tx) => {
                const rideSnap = await tx.get(rideRef);
                const driverSnap = await tx.get(driverRef);

                if (!rideSnap.exists() || rideSnap.data()?.driverId) {
                    throw new Error('Ride is no longer available.');
                }
                if (!driverSnap.exists() || driverSnap.data()?.availability !== 'available') {
                    throw new Error('You are no longer available.');
                }
                
                // Update ride
                tx.update(rideRef, {
                    driverId: driverUser.uid,
                    status: 'matched',
                    publicToDrivers: false,
                });

                // Update driver status
                tx.update(driverRef, {
                    availability: 'busy',
                    currentJobId: ride.id,
                });
            });
            
            // Notify user after successful transaction
            await sendRideAcceptedNotification({
                userId: ride.userId,
                rideId: ride.id,
                driverName: driver.firstName,
            });

            toast({ title: 'Ride Accepted!', description: 'Head to the pickup location.' });
            return true;
        } catch (error: any) {
            console.error('Failed to accept ride:', error);
            toast({ title: 'Acceptance Failed', description: error.message, variant: 'destructive' });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };
    
    const beginRide = async (rideId: string) => {
        if (!driverUser) return;
        setIsActionLoading(true);
        try {
            await startRide({ rideId, driverId: driverUser.uid });
            toast({ title: 'Ride Started', description: 'Please drive safely to the destination.' });
            return true;
        } catch (error: any) {
            toast({ title: 'Failed to Start Ride', description: error.message, variant: 'destructive' });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };
    
     const finishRide = async (rideId: string, paymentMethod: 'wallet' | 'cash', distance: number, duration: number) => {
        setIsActionLoading(true);
        try {
            const result = await completeRide({
                rideId,
                paymentMethod,
                actualDistanceMeters: distance * 1000,
                actualDurationMinutes: duration,
            });
            toast({ title: 'Ride Completed!', description: `Total fare: ₣${result.fare}` });
            return true;
        } catch (error: any) {
            toast({ title: 'Failed to Complete Ride', description: error.message, variant: 'destructive' });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };

    return { isActionLoading, acceptRide, beginRide, finishRide };
}
