'use client';

import { useState } from 'react';
import { useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';

export function useDriverActions() {
    const { user } = useUser();
    const { toast } = useToast();
    const [isActionLoading, setIsActionLoading] = useState(false);

    const callApi = async (endpoint: string, body: any) => {
        if (!user) return null;
        const token = await user.getIdToken();
        const response = await fetch(`/api/rides/${endpoint}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(body),
        });
        return response.json();
    };

    const acceptRide = async (rideId: string) => {
        setIsActionLoading(true);
        try {
            const result = await callApi('accept', { rideId });
            if (result.error) throw new Error(result.error);
            toast({ title: 'Ride Accepted!', description: 'Head to the pickup location.' });
            return true;
        } catch (error: any) {
            toast({ title: 'Acceptance Failed', description: error.message, variant: 'destructive' });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };
    
    const finishRide = async (rideId: string, distanceMeters: number, durationMinutes: number) => {
        setIsActionLoading(true);
        try {
            const result = await callApi('complete', { rideId, distanceMeters, durationMinutes });
            if (result.error) throw new Error(result.error);
            toast({ title: 'Ride Completed!', description: `Total fare: ₣${result.fare}` });
            return true;
        } catch (error: any) {
            toast({ title: 'Settlement Failed', description: error.message, variant: 'destructive' });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };

    return { isActionLoading, acceptRide, finishRide };
}
