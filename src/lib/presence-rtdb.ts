
'use client';
/**
 * @fileOverview Hardened RTDB Presence Protocol.
 * Synchronizes the socket connection state with the Firestore matching grid.
 * 
 * Behavior:
 * - /presence/{role}/{uid} node in RTDB tracks active socket connection.
 * - Intentional Offline: Toggled by pilot, sets Firestore isOnline: false.
 * - Unintentional Offline: onDisconnect() sets RTDB state: 'offline'.
 */

import { ref, onDisconnect, serverTimestamp as rtdbServerTimestamp, set as rtdbSet } from 'firebase/database';
import type { Database } from '@firebase/database';
import { doc, serverTimestamp as firestoreServerTimestamp, updateDoc } from 'firebase/firestore';
import type { Firestore } from '@firebase/firestore';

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

  // 1. Establish RTDB Heartbeat
  rtdbSet(nodeRef, payload).catch((err) => {
    console.error('[Presence] RTDB sync failure:', err);
  });

  // 2. Setup Safety Net: Automatically mark offline if socket severs (background kill/crash)
  onDisconnect(nodeRef)
    .set({ state: 'offline', clientId, lastSeen: rtdbServerTimestamp() })
    .catch((err) => {
      console.error('[Presence] onDisconnect register failed:', err);
    });

  // 3. Grid Manifest Sync: Update Firestore matching node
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
    console.log(`[Presence] Terminating node: ${userId}`);
    
    // Manual Offline: Clear RTDB node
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
    } catch (e) { /* ignore cleanup errors */ }
  };

  return { stop, nodeRef };
}
