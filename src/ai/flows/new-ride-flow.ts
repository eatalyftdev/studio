'use server';
/**
 * @fileOverview A flow to notify drivers about a new ride request.
 *
 * - sendNewRideNotification - A function that sends a notification to all available drivers.
 * - NewRideNotificationInput - The input type for the sendNewRideNotification function.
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

const NewRideNotificationInputSchema = z.object({
  rideId: z.string().describe('The ID of the new ride request.'),
});
export type NewRideNotificationInput = z.infer<typeof NewRideNotificationInputSchema>;

export async function sendNewRideNotification(input: NewRideNotificationInput): Promise<{ success: boolean; error?: string; notifiedCount: number }> {
  return sendNewRideNotificationFlow(input);
}

const sendNewRideNotificationFlow = ai.defineFlow(
  {
    name: 'sendNewRideNotificationFlow',
    inputSchema: NewRideNotificationInputSchema,
    outputSchema: z.object({ success: z.boolean(), error: z.string().optional(), notifiedCount: z.number() }),
  },
  async ({ rideId }) => {
    
    let fcmTokens: string[] = [];
    try {
      // 1. Get all online and available drivers
      const driversSnapshot = await db.collection('drivers')
        .where('status', '==', 'online')
        .where('isAvailable', '==', true)
        .get();
        
      if (driversSnapshot.empty) {
        console.log('No online drivers found to notify.');
        return { success: true, notifiedCount: 0 };
      }

      // 2. Extract their FCM tokens
      driversSnapshot.forEach(doc => {
        const driverData = doc.data();
        if (driverData.fcmToken) {
          fcmTokens.push(driverData.fcmToken);
        }
      });
      
      if (fcmTokens.length === 0) {
          console.log('Online drivers found, but none have FCM tokens.');
          return { success: true, notifiedCount: 0 };
      }

    } catch(error: any) {
        console.error('Error fetching driver tokens:', error);
        return { success: false, error: 'Could not retrieve driver tokens.', notifiedCount: 0 };
    }

    // 3. Construct the FCM multicast message payload
    const notificationPayload = {
      notification: {
        title: 'New Ride Request!',
        body: 'A new ride is available nearby. Tap to view.',
      },
      data: {
          rideId: rideId,
          type: 'new_ride_request',
      },
      // APNs (Apple) specific configuration for background notifications with sound
      apns: {
        payload: {
          aps: {
            'content-available': 1,
            sound: 'notification.mp3', // Critical for custom sound
          },
        },
      },
      // Android specific configuration
      android: {
        priority: 'high' as const,
      },
    };

    // 4. Send the multicast message to all tokens
    try {
      const response = await admin.messaging().sendToDevice(fcmTokens, notificationPayload);
      console.log('Successfully sent notifications:', response);

      // Handle potential cleanup for tokens that are no longer registered
      const tokensToRemove: Promise<any>[] = [];
      response.results.forEach((result, index) => {
        const error = result.error;
        if (error) {
          console.error('Failure sending notification to', fcmTokens[index], error);
          if (error.code === 'messaging/registration-token-not-registered') {
            // Here you would find the driver by token and remove it.
            // This is complex and might be better handled in a separate cleanup task.
          }
        }
      });
      
      return { success: true, notifiedCount: response.successCount };

    } catch (error: any) {
      console.error('Error sending multicast message:', error);
      return { success: false, error: error.message, notifiedCount: 0 };
    }
  }
);
