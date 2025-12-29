
'use client';

import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, getDocs, query, limit } from 'firebase/firestore';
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

      // First, check if the admins collection exists and has any documents.
      const adminsRef = collection(firestore, 'admins');
      const setupQuery = query(adminsRef, limit(1));
      const setupSnapshot = await getDocs(setupQuery);
      const setupComplete = !setupSnapshot.empty;
      setAdminSetupComplete(setupComplete);

      // Then, check if the current user is an admin.
      if (user && setupComplete) {
        const adminDoc = await getDoc(doc(firestore, 'admins', user.uid));
        setIsAdmin(adminDoc.exists());
      } else {
        setIsAdmin(false);
      }
      setIsCheckingAdmin(false);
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
