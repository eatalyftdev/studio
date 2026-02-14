'use client';

import { useState } from 'react';
import { useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';

/**
 * @fileOverview Universal Pilot Lifecycle Hook.
 * Interfaces with the Authority node (Railway or local) for secure mission management.
 * This is a Client Hook using the 'use client' directive.
 */
export function useDriverActions() {
    const { user } = useUser();
    const { toast } = useToast();
    const [isActionLoading, setIsActionLoading] = useState(false);

    // Determine the Authority Node URL (External Railway or Internal NextJS Proxy)
    const apiBase = process.env.NEXT_PUBLIC_RIDE_API || '/api/rides';

    const callApi = async (endpoint: string, body: any) => {
        if (!user) return null;
        const token = await user.getIdToken();
        const response = await fetch(`${apiBase}/${endpoint}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(body),
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Gateway protocol mismatch');
        }
        
        return response.json();
    };

    const acceptRide = async (rideId: string) => {
        setIsActionLoading(true);
        try {
            await callApi('accept', { rideId });
            toast({ title: 'Mission Authorized!', description: 'Heading to the pickup location.' });
            return true;
        } catch (error: any) {
            toast({ title: 'Acceptance Failed', description: error.message, variant: 'destructive' });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };

    const markArrived = async (rideId: string) => {
        setIsActionLoading(true);
        try {
            await callApi('arrived', { rideId });
            toast({ title: 'Arrival Verified', description: 'Passenger has been notified of your presence.' });
            return true;
        } catch (error: any) {
            toast({ title: 'Sync Failed', description: error.message, variant: 'destructive' });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };

    const beginRide = async (rideId: string) => {
        setIsActionLoading(true);
        try {
            await callApi('start', { rideId });
            toast({ title: 'Mission In Progress', description: 'Drive safely to the dropoff node.' });
            return true;
        } catch (error: any) {
            toast({ title: 'Sync Failed', description: error.message, variant: 'destructive' });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };
    
    const finishRide = async (rideId: string, distanceMeters: number, durationMinutes: number) => {
        setIsActionLoading(true);
        try {
            const result = await callApi('complete', { rideId, distanceMeters, durationMinutes });
            toast({ title: 'Mission Accomplished!', description: `Settlement: ₣${result.fare?.toLocaleString()}` });
            return true;
        } catch (error: any) {
            toast({ title: 'Settlement Failed', description: error.message, variant: 'destructive' });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };

    return { isActionLoading, acceptRide, markArrived, beginRide, finishRide };
}
