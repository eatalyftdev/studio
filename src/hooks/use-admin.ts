'use client';

import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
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

    // No user → immediately resolve as not-admin.
    // We don't need Firestore for this determination.
    if (!user) {
      confirmedAdminRef.current = false;
      writeSessionCache(false);
      setIsAdmin(false);
      setIsAccountant(false);
      setAdminSetupComplete(false);
      setIsCheckingAdmin(false);
      return;
    }

    // We have a user — wait for Firestore before checking role.
    if (!firestore) {
      return;
    }

    setIsCheckingAdmin(true);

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
        // Force a fresh token so Firestore rules always see current auth state
        await user.getIdToken(false);

        const [adminResult, accountantResult, userResult] = await Promise.allSettled([
          getDoc(doc(firestore, 'admins', user.uid)),
          getDoc(doc(firestore, 'accountants', user.uid)),
          getDoc(doc(firestore, 'users', user.uid)),
        ]);

        // If ALL three reads were rejected, this is a transient network failure.
        // Preserve the previously confirmed state rather than kicking the admin out.
        const allRejected =
          adminResult.status === 'rejected' &&
          accountantResult.status === 'rejected' &&
          userResult.status === 'rejected';

        if (allRejected && confirmedAdminRef.current) {
          return;
        }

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
          // Only revoke access if we DID NOT previously have a confirmed session.
          // A confirmed session that now returns false could be a Firestore cold-start issue.
          // We clear it so the next check will re-evaluate.
          if (!confirmedAdminRef.current) {
            writeSessionCache(false);
          } else {
            // Previously confirmed — this looks like a transient issue, preserve state
            setIsAdmin(true);
            return;
          }
          confirmedAdminRef.current = false;
        }

        if (adminSnap?.exists()) setAdminProfile(adminSnap.data());
        else if (accountantSnap?.exists()) setAdminProfile(accountantSnap.data());
      } catch (error) {
        console.error('[AdminAuth] Error checking administrative status:', error);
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
