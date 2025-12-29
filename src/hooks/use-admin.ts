
'use client';

import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';

const SUPER_ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminSetupComplete, setAdminSetupComplete] = useState(true);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(true);

  useEffect(() => {
    if (isUserLoading) {
      return; // Wait until Firebase knows who the user is
    }

    setIsCheckingAdmin(true);

    // If there's no user, they can't be an admin.
    if (!user) {
      setIsAdmin(false);
      setAdminSetupComplete(false); // Assume setup is needed if no user
      setIsCheckingAdmin(false);
      return;
    }
    
    // Immediately grant admin status if the UID matches the super admin UID
    if (user.uid === SUPER_ADMIN_UID) {
      setIsAdmin(true);
      setAdminSetupComplete(true);
      setIsCheckingAdmin(false);
      return;
    }
    
    // For any other user, check the /admins collection in the database.
    // This allows for other admins to be added later.
    const checkAdminStatus = async () => {
      if (!firestore) {
        setIsAdmin(false);
        setIsCheckingAdmin(false);
        return;
      }
      
      const adminRef = doc(firestore, 'admins', user.uid);
      try {
        const adminDoc = await getDoc(adminRef);
        setIsAdmin(adminDoc.exists());
      } catch (error) {
        console.error("Error checking admin status:", error);
        setIsAdmin(false);
      } finally {
        setIsCheckingAdmin(false);
      }
    };
    
    checkAdminStatus();
    
    // We can assume setup is complete if the super admin exists.
    // A more robust check might query the admins collection count, but this is simpler.
    setAdminSetupComplete(true);

  }, [user, isUserLoading, firestore]);

  return {
    isAdmin,
    adminSetupComplete,
    user,
    isLoading: isUserLoading || isCheckingAdmin,
    error: userError,
  };
}
