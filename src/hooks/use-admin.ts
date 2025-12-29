
'use client';

import { useUser, useFirestore } from '@/firebase';
import { collection, getDocs, doc, getDoc } from 'firebase/firestore';
import { useEffect, useState, useMemo } from 'react';

// Memoize admin list to prevent re-fetching on every useAdmin call
let adminListCache: string[] | null = null;
let isFetchingAdminList = false;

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
      
      // Fetch admin list only once and cache it.
      if (!adminListCache && !isFetchingAdminList) {
        isFetchingAdminList = true;
        try {
          const adminsRef = collection(firestore, 'admins');
          const adminSnapshot = await getDocs(adminsRef);
          adminListCache = adminSnapshot.docs.map(doc => doc.id);
        } catch (error) {
          console.error("Error fetching admin list:", error);
          adminListCache = []; // On error, assume no admins to prevent blocking
        } finally {
          isFetchingAdminList = false;
        }
      }
      
      // Wait if another component is already fetching the list
      while (isFetchingAdminList) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      if (adminListCache) {
        setAdminSetupComplete(adminListCache.length > 0);
        
        if (user) {
          // The single source of truth: is the user's UID in the cached list?
          setIsAdmin(adminListCache.includes(user.uid));
        } else {
          setIsAdmin(false);
        }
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
