'use client';

import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState, useRef } from 'react';

const SUPER_ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';
const SESSION_CACHE_KEY = 'eatalyft_admin_confirmed';

function readSessionCache(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(SESSION_CACHE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeSessionCache(value: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      sessionStorage.setItem(SESSION_CACHE_KEY, 'true');
    } else {
      sessionStorage.removeItem(SESSION_CACHE_KEY);
    }
  } catch {}
}

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();

  // Seed from sessionStorage so navigations within the same session don't flash
  const [isAdmin, setIsAdmin] = useState(() => readSessionCache());
  const [isAccountant, setIsAccountant] = useState(false);
  const [adminSetupComplete, setAdminSetupComplete] = useState(true);
  // If we have a cached value, start with isCheckingAdmin = false to avoid flash
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(() => !readSessionCache());
  const [adminProfile, setAdminProfile] = useState<any>(null);
  const confirmedAdminRef = useRef(readSessionCache());

  useEffect(() => {
    if (isUserLoading) {
      return;
    }

    // If Firestore isn't ready yet, keep loading state — DO NOT set false here.
    // The effect will re-run when firestore becomes available.
    if (!firestore) {
      return;
    }

    setIsCheckingAdmin(true);

    if (!user) {
      confirmedAdminRef.current = false;
      writeSessionCache(false);
      setIsAdmin(false);
      setIsAccountant(false);
      setAdminSetupComplete(false);
      setIsCheckingAdmin(false);
      return;
    }

    // Super admin always gets access immediately without waiting for Firestore
    if (user.uid === SUPER_ADMIN_UID) {
      confirmedAdminRef.current = true;
      writeSessionCache(true);
      setIsAdmin(true);
      setAdminSetupComplete(true);
      setIsCheckingAdmin(false);
      return;
    }

    const checkAuthStatus = async () => {
      try {
        // allSettled so a permission-denied on one doc never blocks the others
        const [adminResult, accountantResult, userResult] = await Promise.allSettled([
          getDoc(doc(firestore, 'admins', user.uid)),
          getDoc(doc(firestore, 'accountants', user.uid)),
          getDoc(doc(firestore, 'users', user.uid)),
        ]);

        const adminSnap = adminResult.status === 'fulfilled' ? adminResult.value : null;
        const accountantSnap = accountantResult.status === 'fulfilled' ? accountantResult.value : null;
        const userSnap = userResult.status === 'fulfilled' ? userResult.value : null;

        const userData = userSnap?.exists() ? userSnap.data() : {};
        const role = userData?.role || '';

        const adminResolved =
          (adminSnap?.exists() ?? false) || role === 'admin' || user.uid === SUPER_ADMIN_UID;
        const accountantResolved =
          (accountantSnap?.exists() ?? false) || role === 'accountant';

        const hasAccess = adminResolved || accountantResolved;
        setIsAdmin(hasAccess);
        setIsAccountant(accountantResolved);

        if (hasAccess) {
          confirmedAdminRef.current = true;
          writeSessionCache(true);
        } else {
          confirmedAdminRef.current = false;
          writeSessionCache(false);
        }

        if (adminSnap?.exists()) setAdminProfile(adminSnap.data());
        else if (accountantSnap?.exists()) setAdminProfile(accountantSnap.data());
      } catch (error) {
        console.error('[AdminAuth] Error checking administrative status:', error);
        // On unexpected error, preserve last known state — don't log out on transient failures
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
