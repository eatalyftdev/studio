'use client';

import { useUser } from '@/firebase';
import { useEffect, useState, useCallback } from 'react';
import { checkPermission } from '@/lib/permissions';
import { canonicalRole, isAdminRole, devAuthLog } from '@/lib/auth/role-canonical';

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

  const [isAdmin, setIsAdmin] = useState(() => readSessionCache());
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [permissions, setPermissions] = useState<string[]>(() => readPermCache());
  const [role, setRole] = useState<string>(() => readRoleCache());
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(false);
  const [sessionState, setSessionState] = useState<'unknown' | 'admin' | 'not-admin' | 'no-session' | 'error'>('unknown');

  const applyAdminData = useCallback((data: {
    uid: string;
    email: string;
    displayName: string;
    role: string;
    roleId?: string;
    permissions: string[];
    isSuperAdmin: boolean;
  }) => {
    writeSessionCache(true);
    writePermCache(data.permissions);
    writeRoleCache(data.role);

    setIsAdmin(true);
    setPermissions(data.permissions);
    setRole(data.role);
    setAdminProfile({
      uid: data.uid,
      email: data.email || '',
      displayName: data.displayName || '',
      role: data.role,
      roleId: data.roleId,
      permissions: data.permissions,
      isSuperAdmin: data.isSuperAdmin,
    });
  }, []);

  const clearAdmin = useCallback(() => {
    writeSessionCache(false);
    setIsAdmin(false);
    setIsSuperAdmin(false);
    setPermissions([]);
    setRole('admin');
    setAdminProfile(null);
  }, []);

  // Fetch admin status from the session endpoint (single source of truth: session JWT claims)
  const checkAdminStatus = useCallback(async () => {
    if (!user) {
      clearAdmin();
      return;
    }

    // Superadmin UID hard-wire (mirrors server-side logic)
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
      setSessionState('admin');
      return;
    }

    setIsCheckingAdmin(true);
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error('Failed to fetch admin status');
      }
      const body = await res.json();
      const sessionUser = body?.user ?? null;
      
      if (!sessionUser?.role) {
        clearAdmin();
        setSessionState('no-session');
        return;
      }

      // Check if the resolved role is an admin role
      const adminRoles = new Set([
        'admin', 'superadmin', 'super_admin', 'superAdmin', 'accountant', 'support',
      ]);
      
      const role = canonicalRole(sessionUser.role);
      const isAdminRole = ['superadmin', 'admin', 'support', 'accountant'].includes(role);

      if (!isAdminRole) {
        clearAdmin();
        setSessionState('not-admin');
        return;
      }

      // Build permissions from role (server is source of truth for permissions)
      let permissions: string[] = [];
      let isSuperAdmin = false;
      
      if (role === 'superadmin' || role === 'super_admin' || role === 'superAdmin') {
        isSuperAdmin = true;
        permissions = ['*'];
      } else if (role === 'admin') {
        permissions = ['*'];
      } else if (role === 'accountant') {
        permissions = ['transactions', 'accountants'];
      } else if (role === 'support') {
        permissions = ['support'];
      }

      devAuthLog('useAdmin.decision', { decision: 'admin', role });
      setSessionState('admin');
      applyAdminData({
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
        role,
        permissions,
        isSuperAdmin,
      });
    } catch (err) {
      console.warn('[useAdmin] Failed to verify admin status:', err);
      clearAdmin();
      setSessionState('error');
    } finally {
      setIsCheckingAdmin(false);
    }
  }, [user, clearAdmin]);

  useEffect(() => {
    if (isUserLoading) return;
    checkAdminStatus();
  }, [user, isUserLoading, checkAdminStatus]);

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
    sessionState,
  };
}

export default useAdmin;