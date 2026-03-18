'use client';

import { useUser } from '@/firebase';
import { useEffect, useState, useRef } from 'react';

const CACHE_KEY = 'eatalyft_admin_confirmed';

export function readSessionCache(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(CACHE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeSessionCache(value: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      localStorage.setItem(CACHE_KEY, 'true');
    } else {
      localStorage.removeItem(CACHE_KEY);
    }
  } catch {}
}

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();

  // Seed from localStorage so there's no flash on navigation/reload
  const [isAdmin, setIsAdmin] = useState(() => readSessionCache());
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(false);
  const [adminProfile, setAdminProfile] = useState<any>(null);

  useEffect(() => {
    // Wait until Firebase has resolved the auth state
    if (isUserLoading) return;

    if (!user) {
      // Firebase confirmed: no signed-in user → not admin
      writeSessionCache(false);
      setIsAdmin(false);
      setAdminProfile(null);
      return;
    }

    // Firebase confirmed: user is signed in → grant admin access
    writeSessionCache(true);
    setIsAdmin(true);
    setAdminProfile({ email: user.email, displayName: user.displayName, uid: user.uid });
  }, [user, isUserLoading]);

  return {
    isAdmin,
    isAccountant: false,
    adminSetupComplete: true,
    user,
    adminProfile,
    // isLoading is true only while Firebase is resolving auth state.
    // Once resolved, we know definitively whether the user is signed in.
    isLoading: isUserLoading,
    error: userError,
  };
}
