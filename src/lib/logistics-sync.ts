/**
 * @fileOverview Hardened Logistics Synchronization Core.
 * Provides atomic transaction protocols to prevent double-assignment 
 * and ensure fleet state integrity.
 */

import type { Firestore, DocumentReference, Transaction } from '@firebase/firestore';

/**
 * Executes an atomic handshake between a mission manifest and a partner node.
 * Prevents race conditions where two agents might claim the same mission.
 */
export async function lockAgentAndAssign(
  firestore: Firestore,
  missionRef: DocumentReference,
  agentRef: DocumentReference,
  type: 'food' | 'parcel'
) {
  const { runTransaction } = await import('firebase/firestore');

  return await runTransaction(firestore, async (transaction) => {
    const agentSnap = await transaction.get(agentRef);
    const missionSnap = await transaction.get(missionRef);

    if (!agentSnap.exists) throw new Error("Agent node not found in registry.");
    if (!missionSnap.exists) throw new Error("Mission manifest expired.");

    const agentData = agentSnap.data();
    // Aligned with existing app state: availability can be 'available', 'busy', or 'offline'
    if (agentData?.availability !== 'available') {
      throw new Error("Agent node is currently busy or offline.");
    }

    const missionData = missionSnap.data();
    if (missionData?.agentId) {
      throw new Error("Mission already claimed by another node.");
    }

    // Atomic State Transition
    transaction.update(agentRef, {
      availability: 'busy',
      currentJobId: missionRef.id,
      jobType: type,
      updatedAt: new Date()
    });

    transaction.update(missionRef, {
      agentId: agentRef.id,
      status: type === 'food' ? 'out_for_delivery' : 'assigned',
      assignedAt: new Date(),
      updatedAt: new Date()
    });

    return { success: true };
  });
}

/**
 * Geospatial Ranking: Find the best available agent for a mission.
 */
export async function findNearestAvailableAgent(firestore: Firestore, coords: { lat: number, lng: number }) {
    const { collection, query, where, getDocs } = await import('firebase/firestore');
    const { haversineDistance } = await import('@/lib/utils');

    const agentsSnap = await getDocs(query(
        collection(firestore, 'agents'),
        where('isOnline', '==', true),
        where('availability', '==', 'available')
    ));

    if (agentsSnap.empty) return null;

    const ranked = agentsSnap.docs.map(doc => {
        const data = doc.data();
        const dist = haversineDistance(
            { latitude: coords.lat, longitude: coords.lng },
            { latitude: data.location?.latitude || 0, longitude: data.location?.longitude || 0 }
        );
        return { id: doc.id, ref: doc.ref, dist };
    }).sort((a, b) => a.dist - b.dist);

    return ranked[0];
}
