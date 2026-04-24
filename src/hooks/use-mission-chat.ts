'use client';

/**
 * @fileOverview EataLyft Horizon — useMissionChat
 *
 * Auto-creates a Firestore chat session for any active mission and returns
 * the chatId. If a chat session already exists for the given mission, it
 * is returned without creating a duplicate.
 *
 * Supports: ride | parcel | food | handyman | nanny
 *
 * Usage:
 *   const { chatId, isCreating, openChat } = useMissionChat({
 *     missionType: 'ride',
 *     missionId: ride.id,
 *     myUid: user.uid,
 *     otherPartyUid: ride.userId,
 *   });
 */

import { useState, useEffect, useCallback } from 'react';
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  serverTimestamp,
  getDoc,
  doc,
} from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import { useRouter } from 'next/navigation';

type MissionType = 'ride' | 'parcel' | 'food' | 'handyman' | 'nanny';

interface UseMissionChatOptions {
  missionType: MissionType;
  missionId: string | undefined;
  myUid: string | undefined;
  otherPartyUid: string | undefined;
  existingChatId?: string;
}

interface UseMissionChatResult {
  chatId: string | null;
  isCreating: boolean;
  openChat: () => void;
}

// Maps mission type to the Firestore chat document field name
const FIELD_MAP: Record<MissionType, string> = {
  ride: 'rideId',
  parcel: 'parcelId',
  food: 'foodOrderId',
  handyman: 'handymanJobId',
  nanny: 'nannyJobId',
};

// Maps role to collection name for profile lookup
const ROLE_COLLECTION: Record<string, string> = {
  driver: 'drivers',
  agent: 'agents',
  handyman: 'handymen',
  nanny: 'nannies',
  vendor: 'vendors',
  user: 'users',
};

async function fetchParticipantData(
  firestore: ReturnType<typeof useFirestore>,
  uid: string
): Promise<{ name: string; avatarUrl: string; role: string }> {
  if (!firestore || !uid) return { name: 'EataLyft User', avatarUrl: '', role: 'user' };

  const collections = ['drivers', 'agents', 'handymen', 'nannies', 'vendors', 'admins', 'users'];
  for (const col of collections) {
    try {
      const snap = await getDoc(doc(firestore, col, uid));
      if (snap.exists()) {
        const d = snap.data();
        const role = col === 'users' ? (d.role || 'user') : col.replace(/s$/, '').replace(/men$/, 'man');
        return {
          name: `${d.firstName || ''} ${d.lastName || ''}`.trim() || 'EataLyft User',
          avatarUrl: d.photoURL || d.profileImageUrl || d.photoUrl || '',
          role,
        };
      }
    } catch {
      // continue
    }
  }
  return { name: 'EataLyft User', avatarUrl: '', role: 'user' };
}

export function useMissionChat({
  missionType,
  missionId,
  myUid,
  otherPartyUid,
  existingChatId,
}: UseMissionChatOptions): UseMissionChatResult {
  const firestore = useFirestore();
  const router = useRouter();
  const [chatId, setChatId] = useState<string | null>(existingChatId || null);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (existingChatId) {
      setChatId(existingChatId);
      return;
    }

    if (!firestore || !missionId || !myUid || !otherPartyUid) return;
    if (chatId) return; // already resolved

    const field = FIELD_MAP[missionType];

    const resolveOrCreate = async () => {
      setIsCreating(true);
      try {
        // 1. Check for existing chat session
        const q = query(
          collection(firestore, 'chats'),
          where(field, '==', missionId)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          setChatId(snap.docs[0].id);
          return;
        }

        // 2. Fetch participant profiles
        const [myData, otherData] = await Promise.all([
          fetchParticipantData(firestore, myUid),
          fetchParticipantData(firestore, otherPartyUid),
        ]);

        // 3. Create new chat session
        const chatDoc: Record<string, any> = {
          participants: [myUid, otherPartyUid],
          participantsData: {
            [myUid]: myData,
            [otherPartyUid]: otherData,
          },
          [field]: missionId,
          unreadCounts: { [myUid]: 0, [otherPartyUid]: 0 },
          lastMessage: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        const ref = await addDoc(collection(firestore, 'chats'), chatDoc);
        setChatId(ref.id);
      } catch (err) {
        console.error('[useMissionChat] Failed to resolve chat:', err);
      } finally {
        setIsCreating(false);
      }
    };

    resolveOrCreate();
  }, [firestore, missionId, missionType, myUid, otherPartyUid, existingChatId, chatId]);

  const openChat = useCallback(() => {
    if (chatId) {
      router.push(`/chat/${chatId}`);
    }
  }, [chatId, router]);

  return { chatId, isCreating, openChat };
}
