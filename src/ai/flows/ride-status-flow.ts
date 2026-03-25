'use server';
/**
 * @fileOverview A flow to notify a user about updates to their ride status.
 *
 * - sendRideAcceptedNotification - A function that sends a notification when a driver accepts a ride.
 * - RideAcceptedNotificationInput - The input type for the function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { getDb } from '@/ai/firebase';
import { sendToMultipleTokens, extractTokens } from '../notifications';

const RideAcceptedNotificationInputSchema = z.object({
  userId: z.string().describe("The UID of the user to notify."),
  rideId: z.string().describe("The ID of the accepted ride."),
  driverName: z.string().describe("The name of the driver who accepted."),
});
export type RideAcceptedNotificationInput = z.infer<typeof RideAcceptedNotificationInputSchema>;

export async function sendRideAcceptedNotification(input: RideAcceptedNotificationInput): Promise<{ success: boolean; error?: string }> {
  return sendRideAcceptedNotificationFlow(input);
}

const sendRideAcceptedNotificationFlow = ai.defineFlow(
  {
    name: 'sendRideAcceptedNotificationFlow',
    inputSchema: RideAcceptedNotificationInputSchema,
    outputSchema: z.object({ success: z.boolean(), error: z.string().optional() }),
  },
  async ({ userId, rideId, driverName }) => {
    const db = getDb();
    
    // 1. Safely extract tokens from user profile
    const userDoc = await db.collection('users').doc(userId).get();
    const tokens = extractTokens(userDoc.data());

    if (tokens.length === 0) {
      console.log("[EataRide] No FCM tokens found for user:", userId);
      return { success: false, error: 'NO_TOKEN' };
    }

    // 2. Dispatch via multi-token utility
    const result = await sendToMultipleTokens({
      tokens,
      title: 'Your Driver is on the way!',
      body: `${driverName} has accepted your ride request.`,
      data: {
          rideId: rideId,
          type: 'ride_accepted',
      }
    });

    return { 
      success: result.success, 
      error: (result as { error?: string }).error 
    };
  }
);
