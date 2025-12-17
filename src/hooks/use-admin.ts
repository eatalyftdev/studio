
'use client';

import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc, collection, query, limit } from 'firebase/firestore';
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
      if (isUserLoading || !firestore) {
        // We can't do anything until auth is resolved.
        // Let the loading state reflect that.
        return;
      }

      try {
        // Check if any admin account has ever been created by checking the collection.
        const adminsQuery = query(collection(firestore, 'admins'), limit(1));
        const adminSnapshot = await getDoc(adminsQuery);
        const setupFinished = !adminSnapshot.empty;
        setAdminSetupComplete(setupFinished);

        if (user) {
          // If a user is logged in, check if they are an admin.
          const adminDocRef = doc(firestore, 'admins', user.uid);
          const adminDoc = await getDoc(adminDocRef);
          setIsAdmin(adminDoc.exists());
        } else {
          // No user, so not an admin.
          setIsAdmin(false);
        }
      } catch (error) {
        console.error("Error checking admin status in useAdmin:", error);
        setAdminSetupComplete(null);
        setIsAdmin(false);
      } finally {
        setIsLoading(false);
      }
    };

    checkAdminStatus();
  }, [user, isUserLoading, firestore]);

  // Combine auth loading and our internal loading.
  const combinedLoading = isUserLoading || isLoading;
  
  return {
    isAdmin,
    adminSetupComplete,
    user,
    isLoading: combinedLoading,
    error: userError,
  };
}
