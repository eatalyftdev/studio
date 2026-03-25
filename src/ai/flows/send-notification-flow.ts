
'use server';
/**
 * @fileOverview A flow to send a push notification via FCM with high priority and sound.
 *
 * - sendNotification - A function that sends a notification to a specific device.
 * - NotificationInput - The input type for the sendNotification function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { sendToMultipleTokens } from '../notifications';

const NotificationInputSchema = z.object({
  fcmToken: z.string().optional().describe('Deprecated: Use fcmTokens instead.'),
  fcmTokens: z.array(z.string()).optional().describe('List of target device tokens.'),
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
  async ({ fcmToken, fcmTokens, title, body, data, sound }) => {
    const tokens = [...(fcmTokens || [])];
    if (fcmToken) tokens.push(fcmToken);

    if (tokens.length === 0) return { success: false, error: 'NO_TARGET_TOKENS' };
    
    const result = await sendToMultipleTokens({
      tokens,
      title,
      body,
      data,
      sound,
    });

    return { 
      success: result.success, 
      error: (result as { error?: string }).error 
    };
  }
);
