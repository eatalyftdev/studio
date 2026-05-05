'use client';

/**
 * @fileOverview EataLyft — useAuthV2 Hook
 *
 * Provides v2 JWT auth state to any client component.
 * - Reads tokens from localStorage on mount
 * - Auto-refreshes tokens when near expiry (checks every 30 s)
 * - Fetches /api/v2/auth/me for the enriched role-scoped user profile
 * - Provides v2Logout that revokes the server session and clears storage
 *
 * This hook is additive: it works alongside the existing Firebase useUser()
 * hook. If no v2 session is found, isV2Auth is false and the dashboard
 * continues to function via Firebase auth as normal.
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import {
  getStoredV2Tokens,
  getValidV2AccessToken,
  clearV2Tokens,
  logoutV2,
  isV2TokenValid,
} from '@/lib/auth-v2-client';
import type { UserRole } from '@/lib/auth/types';

export interface V2UserProfile {
  uid:      string;
  role:     UserRole;
  email:    string;
  fullName: string;
  phone:    string;
  status:   'active' | 'suspended';
  wallet?:  { balance: number; currency: string };
  [key: string]: unknown;
}

export interface UseAuthV2Result {
  v2User:    V2UserProfile | null;
  v2Role:    UserRole | null;
  v2Uid:     string | null;
  isV2Auth:  boolean;
  v2Loading: boolean;
  v2Balance: number;
  v2Logout:  (callApi?: boolean) => Promise<void>;
  refreshV2: () => Promise<void>;
}

export function useAuthV2(): UseAuthV2Result {
  const [v2User, setV2User]         = useState<V2UserProfile | null>(null);
  const [v2Loading, setV2Loading]   = useState(true);
  const isMounted                   = useRef(true);

  const fetchProfile = useCallback(async () => {
    const token = await getValidV2AccessToken();
    if (!token) {
      if (isMounted.current) { setV2User(null); setV2Loading(false); }
      return;
    }
    try {
      const res = await fetch('/api/v2/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status === 401) clearV2Tokens();
        if (isMounted.current) { setV2User(null); setV2Loading(false); }
        return;
      }
      const data: V2UserProfile = await res.json();
      const stored = getStoredV2Tokens();
      if (isMounted.current) {
        setV2User({
          ...data,
          uid:  stored?.uid  ?? data.uid,
          role: stored?.role ?? data.role,
        });
        setV2Loading(false);
      }
    } catch {
      if (isMounted.current) { setV2User(null); setV2Loading(false); }
    }
  }, []);

  useEffect(() => {
    isMounted.current = true;
    const tokens = getStoredV2Tokens();
    if (!tokens) { setV2Loading(false); return; }

    fetchProfile();

    const interval = setInterval(async () => {
      const t = getStoredV2Tokens();
      if (t && !isV2TokenValid(t)) await fetchProfile();
    }, 30_000);

    return () => {
      isMounted.current = false;
      clearInterval(interval);
    };
  }, [fetchProfile]);

  const v2Logout = useCallback(async (callApi = true) => {
    if (callApi) await logoutV2();
    else clearV2Tokens();
    if (isMounted.current) setV2User(null);
  }, []);

  const storedRole = typeof window !== 'undefined' ? getStoredV2Tokens()?.role ?? null : null;
  const storedUid  = typeof window !== 'undefined' ? getStoredV2Tokens()?.uid  ?? null : null;

  return {
    v2User,
    v2Role:    v2User?.role     ?? storedRole,
    v2Uid:     v2User?.uid      ?? storedUid,
    isV2Auth:  v2User !== null,
    v2Loading,
    v2Balance: v2User?.wallet?.balance ?? 0,
    v2Logout,
    refreshV2: fetchProfile,
  };
}
