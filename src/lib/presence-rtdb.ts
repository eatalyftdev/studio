'use client';
/**
 * Realtime Database presence helper.
 *
 * Usage:
 *   import { startRtdbPresence } from '@/lib/presence-rtdb';
 *   const { stop } = startRtdbPresence({ rtdb, firestore, userId, role: 'driver' });
 *
 * Behavior:
 * - Creates /presence/{role}/{uid} node in RTDB with { state: 'online', lastSeen, clientId }
 * - Uses onDisconnect() to set state:'offline' and lastSeen to RTDB server timestamp
 * - Also writes canonical Firestore fields (status, lastSeen) with non-blocking update so Firestore readers remain consistent
 *
 * Note: For full reliability use RTDB onDisconnect (this file does), and optionally use periodic heartbeats too.
 */

import { ref, onDisconnect, serverTimestamp as rtdbServerTimestamp, set as rtdbSet, Database } from 'firebase/database';
import { doc, serverTimestamp as firestoreServerTimestamp, Firestore } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';

type Opts = {
  rtdb: Database;
  firestore?: Firestore;
  userId: string;
  role?: 'driver' | 'agent' | 'user';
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

  // Set online now
  rtdbSet(nodeRef, payload).catch((err) => {
    console.error('[presence] RTDB set failed', err);
  });

  // Ensure onDisconnect resets to offline with RTDB server timestamp
  onDisconnect(nodeRef)
    .set({ state: 'offline', clientId, lastSeen: rtdbServerTimestamp() })
    .catch((err) => {
      console.error('[presence] RTDB onDisconnect setup failed', err);
    });

  // Also write canonical Firestore fields non-blocking so Firestore-based listeners respond
  if (firestore) {
    const coll = role === 'agent' ? 'agents' : role === 'driver' ? 'drivers' : 'users';
    const fsRef = doc(firestore, `${coll}/${userId}`);
    setDocumentNonBlocking(fsRef, {
      status: 'online',
      lastSeen: firestoreServerTimestamp(),
      // keep legacy compatibility if needed
      isAvailable: true,
      availability: 'online',
    }, { merge: true });
  }

  const stop = () => {
    // Explicit stop: mark offline both in RTDB and Firestore
    rtdbSet(nodeRef, { state: 'offline', clientId, lastSeen: rtdbServerTimestamp() }).catch((err) => {
      console.error('[presence] RTDB set offline failed', err);
    });

    if (firestore) {
      const coll = role === 'agent' ? 'agents' : role === 'driver' ? 'drivers' : 'users';
      const fsRef = doc(firestore, `${coll}/${userId}`);
      setDocumentNonBlocking(fsRef, {
        status: 'offline',
        lastSeen: firestoreServerTimestamp(),
        isAvailable: false,
        availability: 'offline',
      }, { merge: true });
    }

    try {
      onDisconnect(nodeRef).cancel().catch(() => {});
    } catch (e) { /* ignore */ }
  };

  return { stop, nodeRef };
}
