'use client';

/**
 * @fileOverview EataLyft — useOnlineStatus
 *
 * Persists the current user's online presence to Firestore.
 * Writes onlineStatus: 'online' on mount and 'offline' + lastSeen on unmount,
 * tab-hide, or browser close. Works for all roles.
 */

import { useEffect } from 'react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';

const ROLE_COLLECTIONS: Record<string, string[]> = {
  driver:   ['drivers'],
  agent:    ['agents'],
  vendor:   ['vendors'],
  handyman: ['handymen'],
  nanny:    ['nannies'],
  admin:    ['admins'],
  user:     ['users'],
};

async function setPresence(
  firestore: ReturnType<typeof useFirestore>,
  uid: string,
  status: 'online' | 'offline'
) {
  if (!firestore || !uid) return;

  const payload =
    status === 'online'
      ? { onlineStatus: 'online' }
      : { onlineStatus: 'offline', lastSeen: serverTimestamp() };

  // Update across all possible collections (role might not be known client-side)
  const allCollections = ['users', 'drivers', 'agents', 'vendors', 'handymen', 'nannies', 'admins'];
  const updates = allCollections.map(col =>
    updateDoc(doc(firestore, col, uid), payload).catch(() => {})
  );
  await Promise.allSettled(updates);
}

export function useOnlineStatus() {
  const { user } = useUser();
  const firestore = useFirestore();

  useEffect(() => {
    if (!firestore || !user?.uid) return;

    const uid = user.uid;

    // Mark online immediately
    setPresence(firestore, uid, 'online');

    const handleOffline = () => setPresence(firestore, uid, 'offline');
    const handleOnline  = () => setPresence(firestore, uid, 'online');

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setPresence(firestore, uid, 'offline');
      } else {
        setPresence(firestore, uid, 'online');
      }
    };

    window.addEventListener('beforeunload', handleOffline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      setPresence(firestore, uid, 'offline');
      window.removeEventListener('beforeunload', handleOffline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [firestore, user?.uid]);
}
