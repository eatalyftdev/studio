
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
  const [adminProfile, setAdminProfile] = useState<any>(null);

  useEffect(() => {
    if (isUserLoading) {
      return;
    }

    setIsCheckingAdmin(true);

    if (!user) {
      setIsAdmin(false);
      setAdminSetupComplete(false);
      setIsCheckingAdmin(false);
      return;
    }
    
    const checkAdminStatus = async () => {
      if (!firestore) {
        setIsAdmin(false);
        setIsCheckingAdmin(false);
        return;
      }
      
      const adminRef = doc(firestore, 'admins', user.uid);
      try {
        const adminDoc = await getDoc(adminRef);
        if (adminDoc.exists()) {
            setIsAdmin(true);
            setAdminProfile(adminDoc.data());
        } else if (user.uid === SUPER_ADMIN_UID) {
            setIsAdmin(true);
        } else {
            setIsAdmin(false);
        }
      } catch (error) {
        console.error("Error checking admin status:", error);
        setIsAdmin(false);
      } finally {
        setIsCheckingAdmin(false);
      }
    };
    
    checkAdminStatus();
    setAdminSetupComplete(true);

  }, [user, isUserLoading, firestore]);

  return {
    isAdmin,
    adminSetupComplete,
    user,
    adminProfile,
    isLoading: isUserLoading || isCheckingAdmin,
    error: userError,
  };
}
