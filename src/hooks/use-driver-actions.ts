'use client';

import { useState } from 'react';
import { useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api-client';

/**
 * @fileOverview Universal Pilot Lifecycle Hook.
 * Interfaces with the Authority node for secure mission management.
 */
export function useDriverActions() {
    const { user } = useUser();
    const { toast } = useToast();
    const [isActionLoading, setIsActionLoading] = useState(false);

    const apiBase = '/api/rides';

    const callApi = async (endpoint: string, body: any) => {
        if (!user) {
            toast({ title: 'Auth Error', description: 'Log in again to continue.', variant: 'destructive' });
            return null;
        }
        
        try {
            const token = await user.getIdToken();
            const response = await apiClient(`${apiBase}/${endpoint}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(body),
            });
            
            const responseData = await response.json();
            
            if (!response.ok) {
                throw new Error(responseData.message || responseData.error || 'Gateway protocol mismatch');
            }
            
            return responseData;
        } catch (error) {
            console.error(`[Authority Node] ${endpoint} Failure:`, (error as Error).message);
            throw error;
        }
    };

    const acceptRide = async (rideId: string) => {
        if (!rideId) return false;
        setIsActionLoading(true);
        try {
            await callApi('accept', { rideId });
            toast({ title: 'Mission Authorized!', description: 'Heading to the pickup location.' });
            return true;
        } catch (error) {
            toast({
                title: 'Acceptance Failed',
                description: (error as Error).message,
                variant: 'destructive',
            });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };

    const markArrived = async (rideId: string) => {
        if (!rideId) return false;
        setIsActionLoading(true);
        try {
            await callApi('arrived', { rideId });
            toast({ title: 'Arrival Verified', description: 'Passenger has been notified.' });
            return true;
        } catch (error) {
            toast({
                title: 'Signal Error',
                description: (error as Error).message,
                variant: 'destructive',
            });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };

    const beginRide = async (rideId: string) => {
        if (!rideId) return false;
        setIsActionLoading(true);
        try {
            await callApi('start', { rideId });
            toast({ title: 'Mission In Progress', description: 'Drive safely to the dropoff node.' });
            return true;
        } catch (error) {
            toast({
                title: 'Ignition Error',
                description: (error as Error).message,
                variant: 'destructive',
            });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };
    
    const finishRide = async (rideId: string, distanceMeters: number, durationMinutes: number) => {
        if (!rideId) return false;
        setIsActionLoading(true);
        try {
            const result = await callApi('complete', { rideId, distanceMeters, durationMinutes });
            
            if ((result as { error?: string }).error === 'PAYMENT_REQUIRED') {
                return result;
            }

            toast({ title: 'Mission Accomplished!', description: `Settlement: ₣${result.fare?.toLocaleString()}` });
            return true;
        } catch (error) {
            toast({
                title: 'Settlement Node Error',
                description: (error as Error).message,
                variant: 'destructive',
            });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };

    const cancelRide = async (rideId: string) => {
        if (!rideId) return false;
        setIsActionLoading(true);
        try {
            await callApi('cancel', { rideId });
            toast({ title: 'Mission Terminated', description: 'The fleet has been updated.' });
            return true;
        } catch (error) {
            toast({
                title: 'Termination Error',
                description: (error as Error).message,
                variant: 'destructive',
            });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };

    return { isActionLoading, acceptRide, markArrived, beginRide, finishRide, cancelRide };
}
