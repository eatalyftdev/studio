'use client';
/**
 * Realtime Database presence helper.
 *
 * Usage:
 *   const { stop } = startRtdbPresence({ rtdb, firestore, userId, role: 'driver' });
 *
 * Behavior:
 * - Creates /presence/{role}/{uid} node in RTDB with { state: 'online', lastSeen, clientId }
 * - Uses onDisconnect() to set state:'offline' and lastSeen to RTDB server timestamp
 * - Writes initial Firestore fields (isOnline, lastSeen) to ensure consistency.
 * - Cleanup (stop) only affects the RTDB node to avoid race conditions with UI toggles.
 */

import { ref, onDisconnect, serverTimestamp as rtdbServerTimestamp, set as rtdbSet, Database } from 'firebase/database';
import { doc, serverTimestamp as firestoreServerTimestamp, Firestore } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';

type Opts = {
  rtdb: Database;
  firestore?: Firestore;
  userId: string;
  role?: 'driver' | 'agent' | 'user' | 'handyman' | 'nanny';
  clientId?: string;
};

export function startRtdbPresence({
  rtdb,
  firestore,
  userId,
  role = 'driver',
  clientId = `${Date.now()}-${Math.random()}`,
}: Opts) {
  if (!rtdb || !userId) {
    return { stop: () => {} };
  }

  const path = `/presence/${role}/${userId}`;
  const nodeRef = ref(rtdb, path);

  const payload = {
    state: 'online',
    clientId,
    lastSeen: rtdbServerTimestamp(),
  };

  // 1. Set online in RTDB
  rtdbSet(nodeRef, payload).catch((err) => {
    console.error('[presence] RTDB set failed', err);
  });

  // 2. Setup RTDB safety net for unexpected disconnects
  onDisconnect(nodeRef)
    .set({ state: 'offline', clientId, lastSeen: rtdbServerTimestamp() })
    .catch((err) => {
      console.error('[presence] RTDB onDisconnect setup failed', err);
    });

  // 3. Sync initial online state to Firestore
  if (firestore) {
    const collMap: Record<string, string> = {
        agent: 'agents',
        driver: 'drivers',
        handyman: 'handymen',
        nanny: 'nannies',
        user: 'users'
    };
    const coll = collMap[role] || 'users';
    const fsRef = doc(firestore, `${coll}/${userId}`);
    setDocumentNonBlocking(fsRef, {
      isOnline: true,
      availability: 'available',
      lastSeen: firestoreServerTimestamp(),
    }, { merge: true });
  }

  // 4. Return stop handler
  // Note: We do NOT write isOnline: false to Firestore here.
  // The UI toggle handles intentional offline, and onDisconnect handles unintentional.
  const stop = () => {
    rtdbSet(nodeRef, { state: 'offline', clientId, lastSeen: rtdbServerTimestamp() }).catch((err) => {
      console.error('[presence] RTDB set offline failed', err);
    });

    try {
      onDisconnect(nodeRef).cancel().catch(() => {});
    } catch (e) { /* ignore */ }
  };

  return { stop, nodeRef };
}
