
'use client';

import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';

const SUPER_ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAccountant, setIsAccountant] = useState(false);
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
      setIsAccountant(false);
      setAdminSetupComplete(false);
      setIsCheckingAdmin(false);
      return;
    }
    
    const checkAuthStatus = async () => {
      if (!firestore) {
        setIsAdmin(false);
        setIsAccountant(false);
        setIsCheckingAdmin(false);
        return;
      }
      
      try {
        const [adminSnap, accountantSnap, userSnap] = await Promise.all([
            getDoc(doc(firestore, 'admins', user.uid)),
            getDoc(doc(firestore, 'accountants', user.uid)),
            getDoc(doc(firestore, 'users', user.uid))
        ]);

        const userData = userSnap.exists() ? userSnap.data() : {};
        const role = userData.role || '';

        const adminResolved = adminSnap.exists() || role === 'admin' || user.uid === SUPER_ADMIN_UID;
        const accountantResolved = accountantSnap.exists() || role === 'accountant';

        setIsAdmin(adminResolved || accountantResolved); // Accountants pass the admin layout guard
        setIsAccountant(accountantResolved);
        
        if (adminSnap.exists()) setAdminProfile(adminSnap.data());
        else if (accountantSnap.exists()) setAdminProfile(accountantSnap.data());

      } catch (error) {
        console.error("Error checking administrative status:", error);
        setIsAdmin(false);
        setIsAccountant(false);
      } finally {
        setIsCheckingAdmin(false);
      }
    };
    
    checkAuthStatus();
    setAdminSetupComplete(true);

  }, [user, isUserLoading, firestore]);

  return {
    isAdmin, // Returns true for both Admins and Accountants to satisfy layout guards
    isAccountant,
    adminSetupComplete,
    user,
    adminProfile,
    isLoading: isUserLoading || isCheckingAdmin,
    error: userError,
  };
}
