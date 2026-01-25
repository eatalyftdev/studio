'use client';
/**
 * Agent dashboard: uses canonical fields and RTDB presence.
 * - agent can accept parcels via transaction-safe flow
 */

import React, { useEffect, useMemo } from 'react';
import { collection, query, where, orderBy, limit, doc, runTransaction } from 'firebase/firestore';
import { useFirestore, useUser, useDoc, useCollection, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { getDatabase } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';

export default function AgentDashboardPage() {
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();

  const agentProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'agents', user.uid);
  }, [firestore, user]);

  const { data: agent, isLoading: isAgentLoading } = useDoc(agentProfileRef);

  const parcelRequestsQuery = useMemoFirebase(() => {
    if (!firestore || !agent) return null;
    const isOnlineCanonical = agent.status === 'online';
    const isAvailableLegacy = agent.isAvailable === true || agent.availability === 'online';
    if (!isOnlineCanonical || !isAvailableLegacy) return null;
    return query(collection(firestore, 'parcels'), where('publicToAgents', '==', true), orderBy('createdAt', 'desc'), limit(10));
  }, [firestore, agent?.status, agent?.isAvailable, agent?.availability]);

  const { data: parcelRequests } = useCollection(parcelRequestsQuery);

  useEffect(() => {
    if (!rtdb || !firestore || !user || !agent) return;
    const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'agent' });
    return () => stop();
  }, [rtdb, firestore, user, agent]);

  async function acceptParcel(request: any) {
    if (!firestore || !user || !agentProfileRef) return;
    const parcelRef = doc(firestore, 'parcels', request.id);
    try {
      await runTransaction(firestore, async (tx) => {
        const parcelSnap = await tx.get(parcelRef);
        const agentSnap = await tx.get(agentProfileRef);

        if (!parcelSnap.exists()) throw new Error('Parcel not found');
        const parcelData = parcelSnap.data();
        if (parcelData.status !== 'requested') throw new Error('Parcel not available');

        const agentData = agentSnap.data();
        const isAvailable = agentData && (agentData.status === 'online' || agentData.isAvailable === true || agentData.availability === 'online');
        if (!isAvailable) throw new Error('Agent no longer available');

        tx.update(parcelRef, {
          status: 'assigned',
          agentId: user.uid,
          assignedBy: 'agent',
          assignedAt: new Date(),
          publicToAgents: false,
        });

        tx.update(agentProfileRef, {
          status: 'busy',
          isAvailable: false,
          availability: 'busy',
          currentJobId: request.id,
          lastSeen: new Date(),
        });
      });

      toast({ title: 'Parcel accepted', description: 'You have accepted the parcel.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Could not accept parcel', description: err?.message || String(err) });
    }
  }

  if (isUserLoading || isAgentLoading) return <LoadingSpinner />;

  return (
    <div>
      {parcelRequests && parcelRequests.length > 0 ? (
        <div>
          <h3>Available Parcels</h3>
          <pre>{JSON.stringify(parcelRequests[0], null, 2)}</pre>
          <button onClick={() => acceptParcel(parcelRequests[0])}>Accept Parcel</button>
        </div>
      ) : (
        <div>No parcels available</div>
      )}
    </div>
  );
}
