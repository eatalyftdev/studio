'use server';
/**
 * @fileOverview A flow to dispatch mission-critical notifications to bus passengers.
 * 
 * - sendBusTripNotification - Sends push alerts for boarding and departure events.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { getDb } from '@/ai/firebase';
import { sendNotification } from './send-notification-flow';

const BusNotificationInputSchema = z.object({
  tripId: z.string().describe('The ID of the trip node.'),
  type: z.enum(['boarding', 'departure']).describe('The notification protocol type.'),
});

export type BusNotificationInput = z.infer<typeof BusNotificationInputSchema>;

export async function sendBusTripNotification(input: BusNotificationInput): Promise<{ success: boolean; notifiedCount: number }> {
  return busTripNotificationFlow(input);
}

const busTripNotificationFlow = ai.defineFlow(
  {
    name: 'busTripNotificationFlow',
    inputSchema: BusNotificationInputSchema,
    outputSchema: z.object({ success: z.boolean(), notifiedCount: z.number() }),
  },
  async ({ tripId, type }) => {
    const db = getDb();
    
    try {
      // 1. Get Trip Metadata
      const tripSnap = await db.collection('trips').doc(tripId).get();
      if (!tripSnap.exists) throw new Error('Trip node not found');
      const tripData = tripSnap.data()!;

      // 2. Find all passengers booked on this trip
      // We assume the 'bus' collection stores bookings and linked by 'busId' (tripId)
      const bookingsSnap = await db.collection('bus').where('busId', '==', tripId).get();
      
      if (bookingsSnap.empty) {
        return { success: true, notifiedCount: 0 };
      }

      const userIds = bookingsSnap.docs.map(doc => doc.data().userId);
      let notifiedCount = 0;

      // 3. Dispatch Notifications
      const title = type === 'boarding' ? 'Boarding Started! 🚌' : 'Bus Departing! 🚀';
      const body = type === 'boarding' 
        ? `Your bus ${tripData.busNumber || ''} to ${tripData.destination} starts boarding in 30 mins.` 
        : `Your bus to ${tripData.destination} is leaving the terminal now. Safe travels!`;

      for (const uid of userIds) {
        const userDoc = await db.collection('users').doc(uid).get();
        const userData = userDoc.data();
        
        if (userData?.fcmToken) {
          await sendNotification({
            fcmToken: userData.fcmToken as string,
            title: title as string,
            body: body as string,
            sound: 'default',
            data: {
              type: 'bus_update',
              tripId: tripId,
              route: `/history/bus/${tripId}`
            } as Record<string, string>
          }).catch(console.error);
          notifiedCount++;
        }
      }

      // 4. Update Trip Status in Firestore
      await db.collection('trips').doc(tripId).update({
        status: type === 'boarding' ? 'boarding' : 'departed',
        lastPinged: type,
        updatedAt: new Date()
      });

      return { success: true, notifiedCount };

    } catch (error: any) {
      console.error("Bus Notification Flow failed:", error);
      return { success: false, notifiedCount: 0 };
    }
  }
);
