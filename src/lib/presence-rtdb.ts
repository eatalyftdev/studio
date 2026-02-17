'use client';
/**
 * Realtime Database presence helper.
 * 
 * Behavior:
 * - Creates /presence/{role}/{uid} node in RTDB with { state: 'online', lastSeen }
 * - Uses onDisconnect() to set state:'offline' in RTDB.
 * - Synchronizes Firestore fields (isOnline, availability) for the matching engine.
 */

import { ref, onDisconnect, serverTimestamp as rtdbServerTimestamp, set as rtdbSet, Database } from 'firebase/database';
import { doc, serverTimestamp as firestoreServerTimestamp, Firestore, updateDoc } from 'firebase/firestore';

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
  role = 'agent',
  clientId = `${Date.now()}-${Math.random()}`,
}: Opts) {
  if (!rtdb || !userId) {
    return { stop: () => {} };
  }

  const path = `presence/${role}/${userId}`;
  const nodeRef = ref(rtdb, path);

  const payload = {
    state: 'online',
    clientId,
    lastSeen: rtdbServerTimestamp(),
  };

  // 1. Set online in RTDB
  rtdbSet(nodeRef, payload).catch((err) => {
    console.error('[Presence] RTDB sync failed:', err);
  });

  // 2. Setup safety net for unexpected disconnects (app close/crash)
  onDisconnect(nodeRef)
    .set({ state: 'offline', clientId, lastSeen: rtdbServerTimestamp() })
    .catch((err) => {
      console.error('[Presence] RTDB onDisconnect setup failed:', err);
    });

  // 3. Sync state to Firestore for matching authority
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
    
    updateDoc(fsRef, {
      isOnline: true,
      availability: 'available',
      lastSeen: firestoreServerTimestamp(),
    }).catch(console.error);
  }

  const stop = () => {
    // Manual offline toggle
    rtdbSet(nodeRef, { state: 'offline', clientId, lastSeen: rtdbServerTimestamp() }).catch(console.error);
    
    if (firestore) {
        const collMap: Record<string, string> = {
            agent: 'agents',
            driver: 'drivers',
            handyman: 'handymen',
            nanny: 'nannies',
            user: 'users'
        };
        const coll = collMap[role] || 'users';
        updateDoc(doc(firestore, `${coll}/${userId}`), {
            isOnline: false,
            availability: 'offline',
            lastSeen: firestoreServerTimestamp()
        }).catch(console.error);
    }

    try {
      onDisconnect(nodeRef).cancel().catch(() => {});
    } catch (e) { /* ignore */ }
  };

  return { stop, nodeRef };
}
