'use client';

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
                const response = await fetch('/api/services/complete', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ serviceId: deliveryId, type })
                });

                const result = await response.json();
                if (!response.ok) throw new Error(result.error || 'Gateway rejection.');

                toast({ 
                    title: 'Mission Accomplished! 🏁', 
                    description: `Settlement of ₣${result.yield.toLocaleString()} synchronized.` 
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

        } catch (error: any) {
            console.error('[Agent Action] sync error:', error.message);
            toast({ variant: 'destructive', title: 'Sync Error', description: error.message });
            return false;
        } finally {
            setIsActionLoading(false);
        }
    };

    return { isActionLoading, updateMissionStatus };
}
