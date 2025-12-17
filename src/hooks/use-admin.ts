
'use client';

import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc, collection, query, getDocs, limit } from 'firebase/firestore';
import { useEffect, useState } from 'react';

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [adminSetupComplete, setAdminSetupComplete] = useState<boolean | null>(null);

  useEffect(() => {
    const checkAdminStatus = async () => {
      // Start loading
      setIsLoading(true);

      // Can't do anything without Firestore instance.
      if (!firestore) {
        setIsLoading(false);
        setAdminSetupComplete(null); // Unknown state
        return;
      }
      
      try {
        // 1. Check if the setup has ever been completed by looking for ANY admin doc.
        // This is the most reliable signal.
        const adminsQuery = query(collection(firestore, 'admins'), limit(1));
        const adminSnapshot = await getDocs(adminsQuery);
        const setupFinished = !adminSnapshot.empty;
        setAdminSetupComplete(setupFinished);

        // 2. If a user is logged in, check if they are an admin.
        // This runs regardless of auth loading state, but will only find an admin if `user` is present.
        if (user) {
          const adminDocRef = doc(firestore, 'admins', user.uid);
          const adminDoc = await getDoc(adminDocRef);
          setIsAdmin(adminDoc.exists());
        } else {
          // No user, so they can't be an admin.
          setIsAdmin(false);
        }

      } catch (error) {
        console.error("Error checking admin status in useAdmin:", error);
        setAdminSetupComplete(null);
        setIsAdmin(false);
      } finally {
        // This hook's specific loading is done.
        setIsLoading(false);
      }
    };

    checkAdminStatus();
    // This effect should re-run whenever the user's auth state changes.
  }, [user, firestore]);

  // The overall loading state is true if the auth state is still loading OR this hook's internal check is loading.
  const combinedLoading = isUserLoading || isLoading;
  
  return {
    isAdmin,
    adminSetupComplete,
    user,
    isLoading: combinedLoading,
    error: userError,
  };
}
