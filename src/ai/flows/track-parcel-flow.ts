
'use server';
/**
 * @fileOverview A flow to securely find a parcel by its tracking ID.
 *
 * - findParcelByTrackingId - A function that takes a tracking ID and returns the document ID.
 * - TrackParcelInput - The input type for the function.
 * - TrackParcelOutput - The return type for the function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import * as admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';

// This flow relies on the centralized initialization in another file (e.g., auto-assign-flow.ts)
// No need to initialize here.
const db = getFirestore();

const TrackParcelInputSchema = z.object({
  trackingId: z.string().describe('The tracking ID of the parcel.'),
});
export type TrackParcelInput = z.infer<typeof TrackParcelInputSchema>;

const TrackParcelOutputSchema = z.object({
  parcelId: z.string().optional().describe('The document ID of the found parcel.'),
});
export type TrackParcelOutput = z.infer<typeof TrackParcelOutputSchema>;

export async function findParcelByTrackingId(
  input: TrackParcelInput
): Promise<TrackParcelOutput> {
  return trackParcelFlow(input);
}

const trackParcelFlow = ai.defineFlow(
  {
    name: 'trackParcelFlow',
    inputSchema: TrackParcelInputSchema,
    outputSchema: TrackParcelOutputSchema,
  },
  async ({ trackingId }) => {
    if (!trackingId) {
      return { parcelId: undefined };
    }

    try {
      const parcelsRef = db.collection('parcels');
      // Tracking IDs are stored in uppercase. Ensure the search is case-insensitive.
      const q = parcelsRef.where('trackingId', '==', trackingId.toUpperCase()).limit(1);
      const querySnapshot = await q.get();

      if (querySnapshot.empty) {
        return { parcelId: undefined };
      }

      const parcelDoc = querySnapshot.docs[0];
      return { parcelId: parcelDoc.id };

    } catch (error) {
      console.error("Error in trackParcelFlow:", error);
      // Return undefined on error to prevent leaking implementation details
      return { parcelId: undefined };
    }
  }
);
