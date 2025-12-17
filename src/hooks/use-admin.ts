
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
      setIsLoading(true);

      // Can't do anything without Firestore.
      if (!firestore) {
        setIsLoading(false);
        return;
      }
      
      try {
        // First, check if the setup has ever been completed by looking for ANY admin doc.
        const adminsQuery = query(collection(firestore, 'admins'), limit(1));
        const adminSnapshot = await getDocs(adminsQuery);
        const setupFinished = !adminSnapshot.empty;
        setAdminSetupComplete(setupFinished);

        // If auth state is still loading, we wait.
        if (isUserLoading) {
            return;
        }

        // If a user is logged in, check if their UID exists in the /admins collection.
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
        // This check is complete. Auth might still be loading, but this part is done.
        setIsLoading(false);
      }
    };

    checkAdminStatus();
  }, [user, isUserLoading, firestore]);

  // The hook is loading if either the initial auth check is happening OR our specific admin checks are happening.
  const combinedLoading = isUserLoading || isLoading;
  
  return {
    isAdmin,
    adminSetupComplete,
    user,
    isLoading: combinedLoading,
    error: userError,
  };
}
