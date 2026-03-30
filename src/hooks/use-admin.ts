'use client';

import { useUser, useFirestore } from '@/firebase';
import { useEffect, useState, useCallback } from 'react';
import { doc, getDoc } from 'firebase/firestore';

export const SUPER_ADMIN_UID = process.env.NEXT_PUBLIC_ADMIN_UID || 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';
const CACHE_KEY = 'eatalyft_admin_confirmed';
const PERMS_KEY = 'eatalyft_admin_perms';

export function readSessionCache(): boolean {
  if (typeof window === 'undefined') return false;
  try { return localStorage.getItem(CACHE_KEY) === 'true'; } catch { return false; }
}

export function writeSessionCache(value: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (value) localStorage.setItem(CACHE_KEY, 'true');
    else { localStorage.removeItem(CACHE_KEY); localStorage.removeItem(PERMS_KEY); }
  } catch {}
}

function readPermCache(): string[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(PERMS_KEY) || '[]'); } catch { return []; }
}

function writePermCache(perms: string[]) {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(PERMS_KEY, JSON.stringify(perms)); } catch {}
}

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();

  const [isAdmin, setIsAdmin] = useState(() => readSessionCache());
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [permissions, setPermissions] = useState<string[]>(() => readPermCache());
  const [adminProfile, setAdminProfile] = useState<any>(null);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(false);

  useEffect(() => {
    if (isUserLoading) return;

    if (!user) {
      writeSessionCache(false);
      setIsAdmin(false);
      setIsSuperAdmin(false);
      setPermissions([]);
      setAdminProfile(null);
      return;
    }

    // Super admin: immediate access by UID — no Firestore check needed
    if (user.uid === SUPER_ADMIN_UID) {
      writeSessionCache(true);
      writePermCache(['*']);
      setIsAdmin(true);
      setIsSuperAdmin(true);
      setPermissions(['*']);
      setAdminProfile({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || 'Super Administrator',
        role: 'super_admin',
      });
      return;
    }

    // All other users: check admins collection
    if (!firestore) return;

    setIsCheckingAdmin(true);
    getDoc(doc(firestore, 'admins', user.uid))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const perms: string[] = data.permissions || [];
          writeSessionCache(true);
          writePermCache(perms);
          setIsAdmin(true);
          setPermissions(perms);
          setAdminProfile({ ...data, uid: user.uid });
        } else {
          writeSessionCache(false);
          setIsAdmin(false);
          setPermissions([]);
          setAdminProfile(null);
        }
      })
      .catch(() => {
        // On permission error keep existing session state (don't logout)
      })
      .finally(() => setIsCheckingAdmin(false));
  }, [user, isUserLoading, firestore]);

  const hasPermission = useCallback(
    (section: string) => {
      if (!isAdmin) return false;
      if (permissions.includes('*')) return true;
      return permissions.includes(section);
    },
    [isAdmin, permissions]
  );

  // isLoading: true only when there's NO cached admin session yet.
  // If cache already confirmed admin, background checks run silently
  // so pages render immediately and don't show a spinner on every visit.
  const cachedAdmin = readSessionCache();
  const isLoading = (isUserLoading || isCheckingAdmin) && !cachedAdmin;

  return {
    isAdmin,
    isSuperAdmin,
    isAccountant: false,
    adminSetupComplete: true,
    user,
    adminProfile,
    permissions,
    hasPermission,
    isLoading,
    error: userError,
  };
}
