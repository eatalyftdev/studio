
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
    // This effect runs once when the component mounts or dependencies change.
    const checkAdminStatus = async () => {
      // Don't proceed until auth state is resolved and firestore is available.
      if (isUserLoading || !firestore) {
        return;
      }

      // We are now past the initial auth loading. Start our specific loading.
      setIsLoading(true);
      
      try {
        // Check if any admin account has ever been created.
        const adminsCollectionRef = collection(firestore, 'admins');
        const q = query(adminsCollectionRef, limit(1));
        const adminSnapshot = await getDoc(q);
        const setupFinished = !adminSnapshot.empty;
        setAdminSetupComplete(setupFinished);

        // If a user is logged in, check if they are specifically an admin.
        if (user) {
          const adminDocRef = doc(firestore, 'admins', user.uid);
          const adminDoc = await getDoc(adminDocRef);
          setIsAdmin(adminDoc.exists());
        } else {
          setIsAdmin(false);
        }
      } catch (error) {
        console.error("Error in useAdmin hook:", error);
        // Set to default non-admin state in case of error
        setAdminSetupComplete(null);
        setIsAdmin(false);
      } finally {
        // This is crucial: ensure isLoading is set to false after all checks.
        setIsLoading(false);
      }
    };

    checkAdminStatus();

  }, [user, isUserLoading, firestore]);
  
  return {
    isAdmin,
    adminSetupComplete,
    user,
    // The overall loading state depends on both initial auth and our specific admin checks.
    isLoading: isUserLoading || isLoading,
    error: userError,
  };
}
