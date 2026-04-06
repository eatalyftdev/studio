'use client';

import { apiClient } from '@/lib/api-client';
import { useState } from 'react';
import { useUser, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';

/**
 * @fileOverview Universal Agent Lifecycle Hook.
 * Manages mission state transitions and secure settlement via Admin SDK gateway.
 */
export function useAgentActions() {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isActionLoading, setIsActionLoading] = useState(false);

    const updateMissionStatus = async (deliveryId: string, type: 'food' | 'parcel', newStatus: string) => {
        if (!user || !firestore) return false;
        setIsActionLoading(true);

        try {
            // IF DELIVERED: Use the secure Admin SDK API for financial settlement
            if (newStatus === 'delivered') {
                const token = await user.getIdToken();
                const response = await apiClient('/api/services/complete', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ serviceId: deliveryId, type })
                });

                const result = await response.json();
                if (!response.ok) throw new Error((result as { error?: string }).error || result.message || 'Gateway rejection.');

                toast({ 
                    title: 'Mission Accomplished! 🏁', 
                    description: `Settlement of ₣${(result.yield || result.data?.yield || 0).toLocaleString()} synchronized.` 
                });
                return true;
            } 
            
            // OTHERWISE: Perform standard client-side manifest update
            const collectionName = type === 'food' ? 'food_orders' : 'parcels';
            const deliveryRef = doc(firestore, collectionName, deliveryId);
            
            await updateDoc(deliveryRef, { 
                status: newStatus, 
                updatedAt: serverTimestamp() 
            });

            toast({ 
                title: 'Status Synchronized', 
                description: `Mission is now ${newStatus.replace('_', ' ')}.`
            });
            return true;

            return true;

        } catch (error) {
            const errorMessage = (error as Error).message;
            console.error('[Agent Action] sync error:', errorMessage);
            toast({ variant: 'destructive', title: 'Sync Error', description: errorMessage });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };

    return { isActionLoading, updateMissionStatus };
}
