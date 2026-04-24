'use client';

/**
 * @fileOverview EataLyft — useChatInbox
 *
 * Fetches all conversations the current user is a participant of,
 * ordered by most recent activity. Returns live-updating data via
 * Firestore onSnapshot through useCollection.
 */

import { useMemo } from 'react';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { useFirestore, useUser, useCollection, useMemoFirebase } from '@/firebase';

export type ConversationPreview = {
  id: string;
  participants: string[];
  participantsData: Record<string, { name: string; avatarUrl?: string; role?: string }>;
  lastMessage?: { text: string; senderId: string; timestamp: any };
  updatedAt: any;
  createdAt: any;
  unreadCounts?: Record<string, number>;
  rideId?: string;
  parcelId?: string;
  foodOrderId?: string;
  handymanJobId?: string;
  nannyJobId?: string;
};

export function getServiceLabel(conv: ConversationPreview): string {
  if (conv.rideId)       return 'Ride';
  if (conv.parcelId)     return 'Parcel';
  if (conv.foodOrderId)  return 'Food';
  if (conv.handymanJobId) return 'FixHub';
  if (conv.nannyJobId)   return 'LyftCare';
  return 'Direct';
}

export function getServiceColor(conv: ConversationPreview): string {
  if (conv.rideId)       return 'bg-blue-500/10 text-blue-600';
  if (conv.parcelId)     return 'bg-orange-500/10 text-orange-600';
  if (conv.foodOrderId)  return 'bg-emerald-500/10 text-emerald-600';
  if (conv.handymanJobId) return 'bg-purple-500/10 text-purple-600';
  if (conv.nannyJobId)   return 'bg-pink-500/10 text-pink-600';
  return 'bg-primary/10 text-primary';
}

export function useChatInbox() {
  const { user } = useUser();
  const firestore = useFirestore();

  const chatsQuery = useMemoFirebase(() => {
    if (!firestore || !user?.uid) return null;
    return query(
      collection(firestore, 'chats'),
      where('participants', 'array-contains', user.uid),
      orderBy('updatedAt', 'desc')
    );
  }, [firestore, user?.uid]);

  const { data: conversations, isLoading, error } = useCollection<ConversationPreview>(chatsQuery);

  return { conversations: conversations ?? [], isLoading, error };
}

/** Returns total unread message count across all conversations for the current user. */
export function useTotalUnreadCount(): number {
  const { user } = useUser();
  const { conversations } = useChatInbox();

  return useMemo(() => {
    if (!user?.uid) return 0;
    return conversations.reduce((total, conv) => {
      return total + (conv.unreadCounts?.[user.uid] ?? 0);
    }, 0);
  }, [conversations, user?.uid]);
}
