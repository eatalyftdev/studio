
'use client';

import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';

type AdminConfig = {
  adminSetupComplete: boolean | null;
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
      // First, check if the admin setup has been completed at all.
      const settingsDocRef = doc(firestore, 'settings', 'admin_config');
      const settingsDoc = await getDoc(settingsDocRef);
      const setupFinished = settingsDoc.exists() && settingsDoc.data().adminSetupComplete === true;
      setAdminSetupComplete(setupFinished);

      // If setup is complete and a user is logged in, check if they are an admin.
      if (setupFinished && user) {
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
