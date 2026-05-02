'use server';
/**
 * @fileOverview A flow to send a push notification for a new chat message.
 *
 * - sendChatNotification - A function that sends a notification to a specific user.
 * - ChatNotificationInput - The input type for the sendChatNotification function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { getDb } from '@/ai/firebase';
import { sendToMultipleTokens, extractTokens } from '../notifications';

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
  async ({ recipientId, senderName, message: rawMessage, chatId }) => {
    const message =
      rawMessage === '__voice__' ? '🎵 Sent a voice message' :
      rawMessage === '__location__' ? '📍 Shared their location' :
      rawMessage;
    const db = getDb();
    
    // 1. Extract tokens from multiple possible operational nodes
    let tokens: string[] = [];
    
    const collections = ['users', 'agents', 'drivers', 'vendors', 'handymen', 'nannies'];
    for (const col of collections) {
      const snap = await db.collection(col).doc(recipientId).get();
      if (snap.exists) {
        tokens = [...tokens, ...extractTokens(snap.data())];
      }
    }
    
    // Deduplicate
    tokens = Array.from(new Set(tokens));
    
    if (tokens.length === 0) {
        console.log(`[EataChat] No FCM tokens found for recipientId: ${recipientId}`);
        return { success: false, error: 'NO_TOKEN' };
    }

    // 2. Dispatch via multi-token utility
    const result = await sendToMultipleTokens({
      tokens,
      title: `New message from ${senderName}`,
      body: message,
      data: {
          chatId: chatId,
          type: 'chat_message',
      }
    });

    return { 
      success: result.success, 
      error: (result as { error?: string }).error 
    };
  }
);
