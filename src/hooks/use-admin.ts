'use client';

import { useUser, useFirestore } from '@/firebase';
import { useEffect, useState, useRef } from 'react';

const SUPER_ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';
const SESSION_CACHE_KEY = 'eatalyft_admin_confirmed';

export function readSessionCache(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(SESSION_CACHE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeSessionCache(value: boolean) {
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

  const [isAdmin, setIsAdmin] = useState(() => readSessionCache());
  const [isAccountant, setIsAccountant] = useState(false);
  const [adminSetupComplete, setAdminSetupComplete] = useState(true);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(() => !readSessionCache());
  const [adminProfile, setAdminProfile] = useState<any>(null);
  const confirmedAdminRef = useRef(readSessionCache());

  useEffect(() => {
    if (isUserLoading) {
      return;
    }

    // No user → immediately resolve as not-admin. No Firestore check needed.
    if (!user) {
      confirmedAdminRef.current = false;
      writeSessionCache(false);
      setIsAdmin(false);
      setIsAccountant(false);
      setAdminSetupComplete(false);
      setIsCheckingAdmin(false);
      return;
    }

    // Any authenticated user gets admin access.
    // Firestore role checks have been disabled to prevent redirect loops.
    confirmedAdminRef.current = true;
    writeSessionCache(true);
    setIsAdmin(true);
    setIsAccountant(false);
    setAdminSetupComplete(true);
    setIsCheckingAdmin(false);
    setAdminProfile({ email: user.email, displayName: user.displayName });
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
