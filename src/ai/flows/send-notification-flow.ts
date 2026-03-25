
'use server';
/**
 * @fileOverview A flow to send a push notification via FCM with high priority and sound.
 *
 * - sendNotification - A function that sends a notification to a specific device.
 * - NotificationInput - The input type for the sendNotification function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { getMessaging } from '@/ai/firebase';

const NotificationInputSchema = z.object({
  fcmToken: z.string().describe('The Firebase Cloud Messaging token of the device to notify.'),
  title: z.string().describe('The title of the notification.'),
  body: z.string().describe('The body content of the notification.'),
  data: z.record(z.string()).optional().describe('Optional metadata for deep linking.'),
  sound: z.string().optional().default('notification.mp3').describe('Custom sound file name.'),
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
  async ({ fcmToken, title, body, data, sound }) => {
    if (!fcmToken || typeof fcmToken !== 'string') return { success: false, error: 'Invalid or missing target token.' };
    
    const messaging = getMessaging();
    
    const message = {
      token: fcmToken,
      notification: {
        title,
        body,
      },
      data: data || {},
      android: {
        priority: 'high' as const,
        notification: {
            sound: sound || 'default',
            clickAction: 'FLUTTER_NOTIFICATION_CLICK',
        }
      },
      apns: {
        payload: {
          aps: {
            sound: sound || 'default',
            'content-available': 1,
          },
        },
      },
    };

    try {
      const response = await messaging.send(message);
      console.log('FCM: Successfully sent message:', response);
      return { success: true };
    } catch (error: any) {
      console.error('FCM: Error sending message:', error);
      return { success: false, error: error.message };
    }
  }
);
