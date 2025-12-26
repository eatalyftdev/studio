'use server';
/**
 * @fileOverview A flow to automatically assign a parcel to the nearest available agent.
 *
 * - autoAssignParcel - A function that finds the nearest agent and assigns them a parcel.
 * - AutoAssignInput - The input type for the autoAssignParcel function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import * as admin from 'firebase-admin';
import { getFirestore, GeoPoint, Timestamp } from 'firebase-admin/firestore';

if (!admin.apps.length) {
    // This is the single, secure point of initialization.
    // It relies on the FIREBASE_SERVICE_ACCOUNT_KEY environment variable.
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY as string);
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

const db = getFirestore();

// Haversine distance function
function getHaversineDistance(
  coords1: { latitude: number; longitude: number },
  coords2: { latitude: number; longitude: number }
): number {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const R = 6371; // Earth radius in kilometers

  const dLat = toRad(coords2.latitude - coords1.latitude);
  const dLon = toRad(coords2.longitude - coords1.longitude);
  const lat1 = toRad(coords1.latitude);
  const lat2 = toRad(coords2.latitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}


const AutoAssignInputSchema = z.object({
  parcelId: z.string().describe('The ID of the parcel to be assigned.'),
});
export type AutoAssignInput = z.infer<typeof AutoAssignInputSchema>;

export async function autoAssignParcel(input: AutoAssignInput): Promise<{ success: boolean; message: string }> {
  return autoAssignParcelFlow(input);
}

const autoAssignParcelFlow = ai.defineFlow(
  {
    name: 'autoAssignParcelFlow',
    inputSchema: AutoAssignInputSchema,
    outputSchema: z.object({ success: z.boolean(), message: z.string() }),
  },
  async ({ parcelId }) => {
    
    const parcelRef = db.collection('parcels').doc(parcelId);
    
    try {
        const parcelDoc = await parcelRef.get();
        if (!parcelDoc.exists) {
            return { success: false, message: "Parcel not found." };
        }
        const parcel = parcelDoc.data();
        if (!parcel || parcel.status !== 'requested' || !parcel.pickupCoords) {
             return { success: false, message: `Parcel is not in a requested state or has no pickup coordinates. Status: ${parcel?.status}` };
        }

        // 1. Fetch available agents
        const agentsQuery = db.collection('agents')
            .where('isAvailable', '==', true)
            .where('status', '==', 'online');
        
        const agentsSnap = await agentsQuery.get();

        if (agentsSnap.empty) {
            await parcelRef.update({
                'autoAssign.attempted': true,
                'autoAssign.attemptedAt': Timestamp.now(),
                'autoAssign.failedReason': 'NO_AVAILABLE_AGENTS'
            });
            return { success: false, message: "No available agents found." };
        }

        // 2. Find nearest agent
        const parcelPickupCoords = {
            latitude: parcel.pickupCoords.lat,
            longitude: parcel.pickupCoords.lng
        };
        
        const nearestAgent = agentsSnap.docs
            .map(doc => ({ id: doc.id, ...doc.data() }))
            .sort((a, b) => {
                if (!a.location || !b.location) return 0;
                const distA = getHaversineDistance(parcelPickupCoords, { latitude: a.location.latitude, longitude: a.location.longitude });
                const distB = getHaversineDistance(parcelPickupCoords, { latitude: b.location.latitude, longitude: b.location.longitude });
                return distA - distB;
            })[0];
            
        if (!nearestAgent) {
            throw new Error("Could not determine nearest agent.");
        }


        // 3. Transaction-Safe Assignment
        await db.runTransaction(async (tx) => {
            const agentRef = db.collection('agents').doc(nearestAgent.id);
            const currentParcelSnap = await tx.get(parcelRef);
            const currentAgentSnap = await tx.get(agentRef);

            if (!currentParcelSnap.exists() || currentParcelSnap.data()?.status !== 'requested') {
                throw new Error("Parcel is no longer available for assignment.");
            }
            if (!currentAgentSnap.exists() || !currentAgentSnap.data()?.isAvailable) {
                 throw new Error("Agent is no longer available.");
            }

            tx.update(parcelRef, {
                status: 'assigned',
                agentId: nearestAgent.id,
                assignedBy: 'auto',
                assignedAt: Timestamp.now(),
                'autoAssign.attempted': true,
                'autoAssign.attemptedAt': Timestamp.now(),
            });

            tx.update(agentRef, {
                isAvailable: false,
                activeParcelId: parcelId
            });
        });

        return { success: true, message: `Parcel ${parcelId} assigned to agent ${nearestAgent.id}` };

    } catch (error: any) {
      console.error("Auto-assignment failed:", error);
       await parcelRef.update({
            'autoAssign.attempted': true,
            'autoAssign.attemptedAt': Timestamp.now(),
            'autoAssign.failedReason': error.message
        }).catch(console.error);
      return { success: false, message: error.message };
    }
  }
);
