'use server';
/**
 * @fileOverview A flow to notify agents about a new delivery request.
 *
 * - sendNewDeliveryNotification - A function that sends a notification to all available agents.
 * - NewDeliveryNotificationInput - The input type for the function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { getDb, getMessaging } from '@/ai/firebase';

const NewDeliveryNotificationInputSchema = z.object({
  orderId: z.string().describe('The ID of the new order/parcel.'),
  orderType: z.string().describe('The type of order (e.g., Food, Parcel).'),
});
export type NewDeliveryNotificationInput = z.infer<typeof NewDeliveryNotificationInputSchema>;

export async function sendNewDeliveryNotification(input: NewDeliveryNotificationInput): Promise<{ success: boolean; error?: string; notifiedCount: number }> {
  return sendNewDeliveryNotificationFlow(input);
}

const sendNewDeliveryNotificationFlow = ai.defineFlow(
  {
    name: 'sendNewDeliveryNotificationFlow',
    inputSchema: NewDeliveryNotificationInputSchema,
    outputSchema: z.object({ success: z.boolean(), error: z.string().optional(), notifiedCount: z.number() }),
  },
  async ({ orderId, orderType }) => {
    const db = getDb();
    const messaging = getMessaging();
    
    let fcmTokens: string[] = [];
    try {
      const agentsSnapshot = await db.collection('agents')
        .where('status', '==', 'online')
        .where('isAvailable', '==', true)
        .get();
        
      if (agentsSnapshot.empty) {
        console.log('No online agents found to notify.');
        return { success: true, notifiedCount: 0 };
      }

      agentsSnapshot.forEach(doc => {
        const agentData = doc.data();
        if (agentData.fcmToken && typeof agentData.fcmToken === 'string' && agentData.fcmToken.length > 10) {
          fcmTokens.push(agentData.fcmToken);
        }
      });
      
      if (fcmTokens.length === 0) {
          console.log('Online agents found, but none have FCM tokens.');
          return { success: true, notifiedCount: 0 };
      }

    } catch(error) {
        console.error('Error fetching agent tokens:', error);
        return { success: false, error: 'Could not retrieve agent tokens.', notifiedCount: 0 };
    }

    const notificationPayload = {
      notification: {
        title: `New ${orderType} Delivery Request!`,
        body: 'A new delivery is available nearby. Tap to view.',
      },
      data: {
          orderId: orderId,
          orderType: orderType,
          type: 'new_delivery_request',
      },
      apns: {
        payload: {
          aps: {
            'content-available': 1,
            sound: 'notification.mp3',
          },
        },
      },
      android: {
        priority: 'high' as const,
      },
    };

    try {
      const response = await messaging.sendToDevice(fcmTokens, notificationPayload);
      console.log('Successfully sent notifications to agents:', response);
      
      return { success: true, notifiedCount: response.successCount };

    } catch (error) {
      console.error('Error sending multicast message to agents:', error);
      return { success: false, error: (error as Error).message, notifiedCount: 0 };
    }
  }
);
