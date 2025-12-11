'use server';
/**
 * @fileOverview A flow to send a push notification via FCM.
 *
 * - sendNotification - A function that sends a notification to a specific device.
 * - NotificationInput - The input type for the sendNotification function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import * as admin from 'firebase-admin';

// Initialize Firebase Admin SDK if not already initialized
if (!admin.apps.length) {
    // In a real production environment, you would use environment variables
    // or Google Cloud's built-in service account authentication.
    // For this example, we assume the environment is configured.
    admin.initializeApp();
}

const NotificationInputSchema = z.object({
  fcmToken: z.string().describe('The Firebase Cloud Messaging token of the device to notify.'),
  title: z.string().describe('The title of the notification.'),
  body: z.string().describe('The body content of the notification.'),
});
export type NotificationInput = z.infer<typeof NotificationInputSchema>;

export async function sendNotification(input: NotificationInput): Promise<{ success: boolean; error?: string }> {
  return sendNotificationFlow(input);
}

const sendNotificationFlow = ai.defineFlow(
  {
    name: 'sendNotificationFlow',
    inputSchema: NotificationInputSchema,
    outputSchema: z.object({ success: z.boolean(), error: z.string().optional() }),
  },
  async ({ fcmToken, title, body }) => {
    const message = {
      token: fcmToken,
      notification: {
        title,
        body,
      },
    };

    try {
      const response = await admin.messaging().send(message);
      console.log('Successfully sent message:', response);
      return { success: true };
    } catch (error: any) {
      console.error('Error sending message:', error);
      return { success: false, error: error.message };
    }
  }
);
