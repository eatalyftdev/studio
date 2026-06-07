'use client';

import { useUser, useFirestore } from '@/firebase';
import { useEffect, useState, useCallback, useRef } from 'react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import type { Unsubscribe } from '@firebase/firestore';
import { checkPermission } from '@/lib/permissions';

// Superadmin identity is determined server-side by the is_superadmin() DB function.
// Never hardcode UIDs — use profile.role === 'superadmin' for client-side checks.
export const SUPER_ADMIN_UID = '';
const CACHE_KEY = 'eatalyft_admin_confirmed';
const PERMS_KEY = 'eatalyft_admin_perms';
const ROLE_KEY = 'eatalyft_admin_role';
const ROLE_ID_KEY = 'eatalyft_admin_role_id';

export function readSessionCache(): boolean {
  if (typeof window === 'undefined') return false;
  try { return localStorage.getItem(CACHE_KEY) === 'true'; } catch { return false; }
}

export function writeSessionCache(value: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (value) localStorage.setItem(CACHE_KEY, 'true');
    else {
      localStorage.removeItem(CACHE_KEY);
      localStorage.removeItem(PERMS_KEY);
      localStorage.removeItem(ROLE_KEY);
      localStorage.removeItem(ROLE_ID_KEY);
    }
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

function readRoleCache(): string {
  if (typeof window === 'undefined') return 'admin';
  try { return localStorage.getItem(ROLE_KEY) || 'admin'; } catch { return 'admin'; }
}

function writeRoleCache(role: string) {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(ROLE_KEY, role); } catch {}
}

export interface AdminProfile {
  uid: string;
  email: string;
  displayName: string;
  role: string;
  roleId?: string;
  permissions: string[];
  isSuperAdmin: boolean;
  createdAt?: any;
}

export function useAdmin() {
  const { user, isUserLoading, userError } = useUser();
  const firestore = useFirestore();

  const [isAdmin, setIsAdmin] = useState(() => readSessionCache());
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [permissions, setPermissions] = useState<string[]>(() => readPermCache());
  const [role, setRole] = useState<string>(() => readRoleCache());
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(false);

  const unsubscribeRef = useRef<Unsubscribe | null>(null);
  const unsubscribeRoleRef = useRef<Unsubscribe | null>(null);

  const applyAdminData = useCallback((data: any, uid: string) => {
    const perms: string[] = data.permissions || [];
    const adminRole: string = data.role || 'admin';

    writeSessionCache(true);
    writePermCache(perms);
    writeRoleCache(adminRole);

    setIsAdmin(true);
    setPermissions(perms);
    setRole(adminRole);
    setAdminProfile({
      uid,
      email: data.email || '',
      displayName: data.displayName || '',
      role: adminRole,
      roleId: data.roleId,
      permissions: perms,
      isSuperAdmin: data.isSuperAdmin === true,
    });
  }, []);

  const clearAdmin = useCallback(() => {
    writeSessionCache(false);
    setIsAdmin(false);
    setIsSuperAdmin(false);
    setPermissions([]);
    setRole('admin');
    setAdminProfile(null);
    unsubscribeRef.current?.();
    unsubscribeRoleRef.current?.();
  }, []);

  useEffect(() => {
    if (isUserLoading) return;

    if (!user) {
      clearAdmin();
      return;
    }

    if (user.uid === SUPER_ADMIN_UID) {
      writeSessionCache(true);
      writePermCache(['*']);
      writeRoleCache('super_admin');
      setIsAdmin(true);
      setIsSuperAdmin(true);
      setPermissions(['*']);
      setRole('super_admin');
      setAdminProfile({
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || 'Super Administrator',
        role: 'super_admin',
        permissions: ['*'],
        isSuperAdmin: true,
      });
      return;
    }

    if (!firestore) return;

    setIsCheckingAdmin(true);

    const adminDocRef = doc(firestore, 'admins', user.uid);

    const unsubscribeAdmin = onSnapshot(
      adminDocRef,
      async (snap) => {
        if (!snap.exists()) {
          clearAdmin();
          setIsCheckingAdmin(false);
          return;
        }

        const data = snap.data();
        let mergedPermissions: string[] = data.permissions || [];

        if (data.roleId && firestore) {
          unsubscribeRoleRef.current?.();
          const roleDocRef = doc(firestore, 'roles', data.roleId);
          const unsubscribeRole = onSnapshot(roleDocRef, (roleSnap) => {
            if (roleSnap.exists()) {
              const roleData = roleSnap.data();
              const rolePerms: string[] = roleData.permissions || [];
              const combined = [...new Set([...(data.permissions || []), ...rolePerms])];
              writePermCache(combined);
              setPermissions(combined);
              setAdminProfile(prev => prev ? { ...prev, permissions: combined } : null);
            }
          });
          unsubscribeRoleRef.current = unsubscribeRole;

          const roleSnap = await getDoc(roleDocRef);
          if (roleSnap.exists()) {
            const roleData = roleSnap.data();
            mergedPermissions = [...new Set([...mergedPermissions, ...(roleData.permissions || [])])];
          }
        }

        applyAdminData({ ...data, permissions: mergedPermissions }, user.uid);
        setIsCheckingAdmin(false);
      },
      () => {
        setIsCheckingAdmin(false);
      }
    );

    unsubscribeRef.current = unsubscribeAdmin;

    return () => {
      unsubscribeAdmin();
      unsubscribeRoleRef.current?.();
    };
  }, [user, isUserLoading, firestore, applyAdminData, clearAdmin]);

  const hasPermission = useCallback(
    (section: string) => {
      if (!isAdmin) return false;
      return checkPermission(permissions, section);
    },
    [isAdmin, permissions]
  );

  const cachedAdmin = readSessionCache();
  const isLoading = (isUserLoading || isCheckingAdmin) && !cachedAdmin;

  return {
    isAdmin,
    isSuperAdmin,
    isAccountant: permissions.includes('accountants') || permissions.includes('transactions'),
    adminSetupComplete: true,
    user,
    adminProfile,
    permissions,
    role,
    hasPermission,
    isLoading,
    error: userError,
  };
}
