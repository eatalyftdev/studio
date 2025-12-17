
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
    if (isUserLoading || !firestore) {
      setIsLoading(true);
      return;
    }

    const checkAdminStatus = async () => {
      setIsLoading(true);
      
      // Check if any admin account has ever been created.
      const adminsCollectionRef = collection(firestore, 'admins');
      const q = query(adminsCollectionRef, limit(1));
      const adminSnapshot = await getDoc(q);
      const setupFinished = !adminSnapshot.empty;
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
