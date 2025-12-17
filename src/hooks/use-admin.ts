
'use client';

import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';

type AdminConfig = {
  adminSetup: boolean;
}

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [adminSetupComplete, setAdminSetupComplete] = useState<boolean | null>(null);

  useEffect(() => {
    if (isUserLoading || !firestore) {
      setIsLoading(true);
      return;
    }

    const checkAdminStatus = async () => {
      setIsLoading(true);
      // Check if the bootstrap flag is set.
      const bootstrapDocRef = doc(firestore, 'system', 'bootstrap');
      const bootstrapDoc = await getDoc(bootstrapDocRef);
      const setupFinished = bootstrapDoc.exists(); // If the doc exists, we assume setup has run.
      setAdminSetupComplete(setupFinished);

      // If a user is logged in, check if they are an admin.
      if (user) {
        const adminDocRef = doc(firestore, 'admins', user.uid);
        try {
          const adminDoc = await getDoc(adminDocRef);
          setIsAdmin(adminDoc.exists());
        } catch (error) {
          console.error("Error checking admin status:", error);
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }
      setIsLoading(false);
    };

    checkAdminStatus();

  }, [user, isUserLoading, firestore]);
  
  return {
    isAdmin,
    adminSetupComplete,
    user,
    isLoading: isUserLoading || isLoading,
    error: userError,
  };
}
