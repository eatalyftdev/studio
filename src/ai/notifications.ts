import { getMessaging } from './firebase';
import { filterExternalPushTokens } from '@/lib/environment/notifications';
import type { Message } from 'firebase-admin/messaging';

/**
 * @fileOverview Core Notification Dispatcher.
 * Support for multi-token delivery to ensure all user devices receive alerts.
 */

export interface MultiNotificationInput {
  tokens: string[];
  title: string;
  body: string;
  data?: Record<string, string>;
  sound?: string;
}

/**
 * Sends a notification to multiple FCM tokens simultaneously.
 * Uses sendEach for optimized batch delivery.
 */
export async function sendToMultipleTokens(input: MultiNotificationInput) {
  const { tokens, title, body, data, sound } = input;
  
  // Deduplicate and filter tokens
  const validTokens = Array.from(new Set(filterExternalPushTokens(tokens.filter(t => t && typeof t === 'string'))));
  
  if (validTokens.length === 0) {
    return { success: false, error: 'NO_VALID_TOKENS' };
  }

  const messaging = getMessaging();
  
  const messages: Message[] = validTokens.map(token => ({
    token,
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
  }));

  try {
    const response = await (messaging as any).sendEach(messages);
    console.log(`[EataNotify] Batch results: ${response.successCount} success, ${response.failureCount} failure.`);
    
    return { 
      success: true, 
      successCount: response.successCount, 
      failureCount: response.failureCount,
      responses: response.responses 
    };
  } catch (error: any) {
    console.error('[EataNotify] Fatal batch dispatch error:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Utility to extract tokens from a Firestore document.
 * Handles both legacy 'fcmToken' string and modern 'fcmTokens' array.
 */
export function extractTokens(data: any): string[] {
    const tokens: string[] = [];
    if (data?.fcmToken) tokens.push(data.fcmToken);
    if (Array.isArray(data?.fcmTokens)) {
        data.fcmTokens.forEach((t: any) => {
            if (t && typeof t === 'string') tokens.push(t);
        });
    }
    return Array.from(new Set(tokens));
}
