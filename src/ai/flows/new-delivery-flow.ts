'use server';
/**
 * @fileOverview A flow to notify agents about a new delivery request.
 *
 * - sendNewDeliveryNotification - A function that sends a notification to all available agents.
 * - NewDeliveryNotificationInput - The input type for the function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { getDb } from '@/ai/firebase';
import { sendToMultipleTokens, extractTokens } from '../notifications';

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
    
    let allTokens: string[] = [];
    try {
      const agentsSnapshot = await db.collection('agents')
        .where('status', '==', 'online')
        .where('isAvailable', '==', true)
        .get();
        
      if (agentsSnapshot.empty) {
        console.log('[EataDelivery] No online agents found to notify.');
        return { success: true, notifiedCount: 0 };
      }

      agentsSnapshot.forEach(doc => {
        allTokens = [...allTokens, ...extractTokens(doc.data())];
      });
      
      // Deduplicate
      allTokens = Array.from(new Set(allTokens));

      if (allTokens.length === 0) {
          console.log('[EataDelivery] Online agents found, but none have FCM tokens.');
          return { success: true, notifiedCount: 0 };
      }

    } catch(error: any) {
        console.error('[EataDelivery] Error fetching agent tokens:', error);
        return { success: false, error: 'Could not retrieve agent tokens.', notifiedCount: 0 };
    }

    // 2. Dispatch via multi-token utility
    const result = await sendToMultipleTokens({
      tokens: allTokens,
      title: `New ${orderType} Delivery Request!`,
      body: 'A new delivery is available nearby. Tap to view.',
      data: {
          orderId: orderId,
          orderType: orderType,
          type: 'new_delivery_request',
      },
      sound: 'notification.mp3'
    });

    return { 
      success: result.success, 
      error: (result as { error?: string }).error,
      notifiedCount: result.successCount || 0
    };
  }
);
