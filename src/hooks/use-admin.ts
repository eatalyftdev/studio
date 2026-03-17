
'use client';

import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState, useRef } from 'react';

const SUPER_ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAccountant, setIsAccountant] = useState(false);
  const [adminSetupComplete, setAdminSetupComplete] = useState(true);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(true);
  const [adminProfile, setAdminProfile] = useState<any>(null);
  // Track last confirmed admin status to avoid spurious redirects on transient errors
  const confirmedAdminRef = useRef(false);

  useEffect(() => {
    if (isUserLoading) {
      return;
    }

    setIsCheckingAdmin(true);

    if (!user) {
      // Only clear admin status if we never confirmed it (avoids brief flashes)
      if (!confirmedAdminRef.current) {
        setIsAdmin(false);
        setIsAccountant(false);
        setAdminSetupComplete(false);
      } else {
        // User logged out — clear everything
        confirmedAdminRef.current = false;
        setIsAdmin(false);
        setIsAccountant(false);
        setAdminSetupComplete(false);
      }
      setIsCheckingAdmin(false);
      return;
    }

    // Super admin always gets access immediately without waiting for Firestore
    if (user.uid === SUPER_ADMIN_UID) {
      setIsAdmin(true);
      confirmedAdminRef.current = true;
      setAdminSetupComplete(true);
      setIsCheckingAdmin(false);
      return;
    }

    const checkAuthStatus = async () => {
      if (!firestore) {
        // Firestore not ready — preserve existing state and retry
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

        const hasAccess = adminResolved || accountantResolved;
        setIsAdmin(hasAccess);
        setIsAccountant(accountantResolved);

        if (hasAccess) {
          confirmedAdminRef.current = true;
        }

        if (adminSnap.exists()) setAdminProfile(adminSnap.data());
        else if (accountantSnap.exists()) setAdminProfile(accountantSnap.data());

      } catch (error) {
        console.error("Error checking administrative status:", error);
        // On Firestore error, preserve the last known state to prevent spurious logouts.
        // If the user was previously confirmed as admin, keep that status.
        if (!confirmedAdminRef.current) {
          setIsAdmin(false);
          setIsAccountant(false);
        }
      } finally {
        setIsCheckingAdmin(false);
      }
    };

    checkAuthStatus();
    setAdminSetupComplete(true);

  }, [user, isUserLoading, firestore]);

  return {
    isAdmin,
    isAccountant,
    adminSetupComplete,
    user,
    adminProfile,
    isLoading: isUserLoading || isCheckingAdmin,
    error: userError,
  };
}
