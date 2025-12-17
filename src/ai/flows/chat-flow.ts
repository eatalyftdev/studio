
'use server';
/**
 * @fileOverview A flow to send a push notification for a new chat message.
 *
 * - sendChatNotification - A function that sends a notification to a specific user.
 * - ChatNotificationInput - The input type for the sendChatNotification function.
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

const ChatNotificationInputSchema = z.object({
  recipientId: z.string().describe('The UID of the user to notify.'),
  senderName: z.string().describe('The name of the user sending the message.'),
  message: z.string().describe('The content of the chat message.'),
  chatId: z.string().describe('The ID of the chat session.'),
});
export type ChatNotificationInput = z.infer<typeof ChatNotificationInputSchema>;

export async function sendChatNotification(input: ChatNotificationInput): Promise<{ success: boolean; error?: string }> {
  return sendChatNotificationFlow(input);
}

const sendChatNotificationFlow = ai.defineFlow(
  {
    name: 'sendChatNotificationFlow',
    inputSchema: ChatNotificationInputSchema,
    outputSchema: z.object({ success: z.boolean(), error: z.string().optional() }),
  },
  async ({ recipientId, senderName, message, chatId }) => {
    
    // 1. Get the recipient's FCM token from their user document
    let fcmToken: string | undefined;
    try {
      // First, try to get the token from the 'users' collection
      const userDoc = await db.collection('users').doc(recipientId).get();
      if (userDoc.exists() && userDoc.data()?.fcmToken) {
        fcmToken = userDoc.data()?.fcmToken;
      } else {
        // If not found, try the 'agents' collection
        const agentDoc = await db.collection('agents').doc(recipientId).get();
        if (agentDoc.exists() && agentDoc.data()?.fcmToken) {
          fcmToken = agentDoc.data()?.fcmToken;
        }
      }
      
      if (!fcmToken) {
          console.error(`FCM token not found for recipientId: ${recipientId}`);
          return { success: false, error: 'FCM token not found for recipient.' };
      }

    } catch(error: any) {
        console.error('Error fetching FCM token:', error);
        return { success: false, error: 'Could not retrieve FCM token.' };
    }


    // 2. Construct the FCM message payload
    const notificationPayload = {
      token: fcmToken,
      notification: {
        title: `New message from ${senderName}`,
        body: message,
      },
      data: {
          chatId: chatId,
          type: 'chat_message', // Custom data to help client-side routing
      },
      // APNs (Apple) specific configuration for background notifications
      apns: {
        payload: {
          aps: {
            'content-available': 1,
          },
        },
      },
      // Android specific configuration
      android: {
        priority: 'high' as const,
      },
    };

    // 3. Send the message
    try {
      const response = await admin.messaging().send(notificationPayload);
      console.log('Successfully sent message:', response);
      return { success: true };
    } catch (error: any) {
      console.error('Error sending message:', error);
      // Common errors: 'messaging/invalid-argument', 'messaging/registration-token-not-registered'
      // Handle token cleanup if it's not registered anymore
       if (error.code === 'messaging/registration-token-not-registered') {
        // You might want to remove the invalid token from your database here
      }
      return { success: false, error: error.message };
    }
  }
);
