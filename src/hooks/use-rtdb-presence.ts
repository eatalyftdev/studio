'use client';
import { useState, useEffect } from 'react';
import { getDatabase, ref, onValue, off } from 'firebase/database';
import { useFirebaseApp } from '@/firebase';

/**
 * Hook to monitor the real-time connectivity status of all users
 * from the Firebase Realtime Database presence node.
 */
export function useRtdbPresence() {
    const firebaseApp = useFirebaseApp();
    const [presence, setPresence] = useState<any>({});

    useEffect(() => {
        if (!firebaseApp) return;
        const rtdb = getDatabase(firebaseApp);
        const presenceRef = ref(rtdb, 'presence');

        const callback = (snapshot: any) => {
            if (snapshot.exists()) {
                setPresence(snapshot.val());
            } else {
                setPresence({});
            }
        };

        onValue(presenceRef, callback);

        return () => off(presenceRef, 'value', callback);
    }, [firebaseApp]);

    return presence;
}
