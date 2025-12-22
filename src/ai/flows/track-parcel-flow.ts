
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

// Check if the app is already initialized to prevent errors
if (!admin.apps.length) {
  // In a real app, you would load the service account from a secure location
  const serviceAccount = require('@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json');
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
  });
}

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
      // Case-insensitive search might be needed in a real app, but for now we do exact match.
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
