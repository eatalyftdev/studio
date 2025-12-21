
'use server';
/**
 * @fileOverview A flow to notify a user about updates to their ride status.
 *
 * - sendRideAcceptedNotification - A function that sends a notification when a driver accepts a ride.
 * - RideAcceptedNotificationInput - The input type for the function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import * as admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import serviceAccount from '@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json';

// Initialize Firebase Admin SDK if not already initialized
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount as admin.ServiceAccount)
  });
}

const db = getFirestore();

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
    
    // 1. Get the user's FCM token from their document
    let fcmToken: string | undefined;
    try {
      const userDoc = await db.collection('users').doc(userId).get();
      if (userDoc.exists() && userDoc.data()?.fcmToken) {
        fcmToken = userDoc.data()?.fcmToken;
      } else {
        console.error(`FCM token not found for user: ${userId}`);
        return { success: false, error: 'FCM token not found for user.' };
      }
    } catch(error: any) {
        console.error('Error fetching user FCM token:', error);
        return { success: false, error: 'Could not retrieve user FCM token.' };
    }

    // 2. Construct the FCM message payload
    const notificationPayload = {
      token: fcmToken,
      notification: {
        title: 'Your Driver is on the way!',
        body: `${driverName} has accepted your ride request.`,
      },
      data: {
          rideId: rideId,
          type: 'ride_accepted', // Custom data for client-side routing
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
          },
        },
      },
      android: {
        priority: 'high' as const,
      },
    };

    // 3. Send the message
    try {
      const response = await admin.messaging().send(notificationPayload);
      console.log('Successfully sent ride accepted notification:', response);
      return { success: true };
    } catch (error: any) {
      console.error('Error sending message:', error);
      return { success: false, error: error.message };
    }
  }
);
