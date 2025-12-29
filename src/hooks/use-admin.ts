
'use client';

import { useUser, useFirestore } from '@/firebase';
import { collection, getDocs, doc } from 'firebase/firestore';
import { useEffect, useState } from 'react';

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminSetupComplete, setAdminSetupComplete] = useState(false);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(true);

  useEffect(() => {
    if (isUserLoading || !firestore) {
      return;
    }

    const checkAdminStatus = async () => {
      setIsCheckingAdmin(true);
      try {
        const adminsRef = collection(firestore, 'admins');
        const adminSnapshot = await getDocs(adminsRef);
        
        if (adminSnapshot.empty) {
          // If the collection is empty, setup is not complete and user is not an admin.
          setAdminSetupComplete(false);
          setIsAdmin(false);
        } else {
          // If collection is not empty, setup is complete.
          setAdminSetupComplete(true);
          // Now check if the current user is in the list of admins.
          let isCurrentUserAdmin = false;
          if (user) {
            for (const adminDoc of adminSnapshot.docs) {
              if (adminDoc.id === user.uid) {
                isCurrentUserAdmin = true;
                break;
              }
            }
          }
          setIsAdmin(isCurrentUserAdmin);
        }
      } catch (error) {
        console.error("Error checking admin status:", error);
        setIsAdmin(false);
        setAdminSetupComplete(false); // Assume setup is not complete on error
      } finally {
        setIsCheckingAdmin(false);
      }
    };

    checkAdminStatus();
  }, [user, isUserLoading, firestore]);

  return {
    isAdmin,
    adminSetupComplete,
    user,
    isLoading: isUserLoading || isCheckingAdmin,
    error: userError,
  };
}
