
'use client';
/**
 * Agent dashboard: uses canonical fields and RTDB presence.
 * - agent can accept parcels via transaction-safe flow
 */

import React, { useEffect, useMemo, useState } from 'react';
import { collection, query, where, orderBy, limit, doc, runTransaction, getDoc } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { getDatabase, ref, onChildAdded, off, remove, set } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { sendRideAcceptedNotification } from '@/ai/flows/ride-status-flow';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { serverTimestamp } from 'firebase/firestore';

const agentPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');

type AgentProfile = {
  id: string;
  firstName: string;
  isVerified: boolean;
  isOnline: boolean;
  availability: 'available' | 'busy' | 'offline';
  rating: number;
  photoUrl?: string;
  activeParcelId?: string;
};

type DeliveryRequest = {
    id: string;
    userId: string;
    pickupLocation: string;
    dropoffLocation: string;
    price: number;
    userName?: string;
    userPhoto?: string;
    status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled' | 'assigned';
    orderType: 'parcel' | 'food';
    agentId?: string | null;
    createdAt: {
        toDate: () => Date;
    };
}

export default function AgentDashboardPage() {
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const router = useRouter();

  const [availableRequests, setAvailableRequests] = useState<DeliveryRequest[]>([]);

  const agentProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'agents', user.uid);
  }, [firestore, user]);

  const { data: agent, isLoading: isAgentLoading } = useDoc<AgentProfile>(agentProfileRef);

  useEffect(() => {
    if (!rtdb || !firestore || !user || !agent) return;

    const isOnline = agent.isOnline && agent.availability === 'available';

    // Start RTDB presence
    const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'agent' });

    // Listen for new parcels in RTDB if agent is online
    const pendingParcelsRef = ref(rtdb, 'pending_parcels');
    if (isOnline) {
      const listener = onChildAdded(pendingParcelsRef, (snapshot) => {
        const newParcel = { id: snapshot.key, ...snapshot.val() } as DeliveryRequest;
        setAvailableRequests(prev => [newParcel, ...prev]);
        
        // Play notification sound
        new Audio('/notification.mp3').play().catch(e => console.error("Audio play failed", e));
      });

      // Cleanup RTDB listener and presence on unmount
      return () => {
        off(pendingParcelsRef, 'child_added', listener);
        stop();
      };
    }
    
    // Just cleanup presence if offline
    return () => stop();
    
  }, [rtdb, firestore, user, agent]);

  async function acceptParcel(request: DeliveryRequest) {
    if (!firestore || !user || !agentProfileRef || !rtdb) return;

    const parcelRef = doc(firestore, 'parcels', request.id);
    const pendingParcelRtdbRef = ref(rtdb, `pending_parcels/${request.id}`);
    const activeParcelRtdbRef = ref(rtdb, `active_parcels/${user.uid}/${request.id}`);

    try {
      // First, optimistically move the ride in RTDB to make it unavailable to others
      await set(activeParcelRtdbRef, request);
      await remove(pendingParcelRtdbRef);

      await runTransaction(firestore, async (tx) => {
        const parcelSnap = await tx.get(parcelRef);
        const agentSnap = await tx.get(agentProfileRef);

        if (!parcelSnap.exists()) throw new Error('Parcel not found');
        const parcelData = parcelSnap.data();
        if (parcelData.status !== 'requested') throw new Error('Parcel not available');

        const agentData = agentSnap.data();
        if (!agentData || agentData.availability !== 'available') {
            // Rollback RTDB change if agent is not available
            await set(pendingParcelRtdbRef, request);
            await remove(activeParcelRtdbRef);
            throw new Error('Agent no longer available');
        }

        tx.update(parcelRef, {
          status: 'assigned',
          agentId: user.uid,
          assignedBy: 'agent',
          assignedAt: serverTimestamp(),
          publicToAgents: false,
        });

        tx.update(agentProfileRef, {
          availability: 'busy',
          currentJobId: request.id,
          lastSeen: serverTimestamp(),
        });
      });
      
      setAvailableRequests(prev => prev.filter(r => r.id !== request.id));
      toast({ title: 'Parcel accepted', description: 'You have accepted the parcel.' });
      router.push(`/agent/delivery/${request.id}`);

    } catch (err: any) {
      // If Firestore transaction fails, roll back RTDB
      await set(pendingParcelRtdbRef, request);
      await remove(activeParcelRtdbRef);
      console.error("Failed to accept parcel:", err);
      toast({ variant: 'destructive', title: 'Could not accept parcel', description: err?.message || String(err) });
    }
  }

  const handleStatusChange = (isOnline: boolean) => {
    if (!agentProfileRef) return;
    const availability = isOnline ? 'available' : 'offline';
    setDocumentNonBlocking(agentProfileRef, { isOnline, availability, lastSeen: serverTimestamp() }, { merge: true });
    toast({
        title: `You are now ${availability}`,
    });
  };

  if (isUserLoading || isAgentLoading) return <LoadingSpinner />;

  return (
    <div>
        <button onClick={() => handleStatusChange(!agent?.isOnline)}>
            {agent?.isOnline ? 'Go Offline' : 'Go Online'}
        </button>
      {availableRequests.length > 0 ? (
        <div>
          <h3>Available Parcels</h3>
          <pre>{JSON.stringify(availableRequests[0], null, 2)}</pre>
          <button onClick={() => acceptParcel(availableRequests[0])}>Accept Parcel</button>
        </div>
      ) : (
        <div>No parcels available</div>
      )}
    </div>
  );
}
