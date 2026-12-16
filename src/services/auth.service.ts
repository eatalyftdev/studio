/**
 * Centralized auth service for all 15 EataLyft user roles.
 * All authentication and profile/role resolution use Firebase Auth + Firestore.
 * Handles stale-session detection, role extraction, session validation,
 * and PWA resume validation.
 */

import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail as fbSendPasswordResetEmail,
  signOut as fbSignOut,
  onAuthStateChanged as fbOnAuthStateChanged,
  type User as FBUser,
} from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { setSessionFromIdToken } from '@/lib/session-client';

// ── Types ────────────────────────────────────────────────────────────────────

export type UserRole =
  | 'superadmin' | 'admin' | 'accountant' | 'dispatch'
  | 'agency_owner' | 'sub_agent' | 'influencer' | 'creator'
  | 'driver' | 'agent' | 'handyman' | 'nanny' | 'maid'
  | 'hotel' | 'vendor' | 'customer';

export type AccountStatus = 'active' | 'pending' | 'suspended' | 'incomplete';

export interface AuthUser {
  id:                 string;
  email:              string | null;
  role:               UserRole;
  status:             AccountStatus;
  mustChangePassword: boolean;
  session:            { access_token: string };
}

// ── Role classification ───────────────────────────────────────────────────────

export const STAFF_ROLES: UserRole[] = [
  'superadmin', 'admin', 'accountant', 'dispatch',
  'agency_owner', 'sub_agent',
];

export const REQUIRES_ACTIVE_ROLES: UserRole[] = [
  'driver', 'agent', 'handyman', 'nanny', 'maid',
  'hotel', 'vendor', 'influencer', 'creator', 'customer',
];

export function isStaffRole(role: UserRole): boolean {
  return STAFF_ROLES.includes(role);
}

// ── Role → home route map ────────────────────────────────────────────────────

export const ROLE_HOME_ROUTES: Record<UserRole, string> = {
  superadmin:   '/admin',
  admin:        '/admin',
  accountant:   '/admin/finance',
  dispatch:     '/dispatch',
  agency_owner: '/agency',
  sub_agent:    '/agency/tickets',
  influencer:   '/creator',
  creator:      '/creator',
  driver:       '/driver',
  agent:        '/agent',
  handyman:     '/handyman',
  nanny:        '/nanny',
  maid:         '/nanny',
  hotel:        '/hotel',
  vendor:       '/vendor',
  customer:     '/home',
};

export function getHomeRoute(role: UserRole): string {
  return ROLE_HOME_ROUTES[role] ?? '/home';
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Clear all auth keys from localStorage + IndexedDB. */
export function clearLocalAuth(): void {
  if (typeof window === 'undefined') return;

  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && (
      key.startsWith('eatalyft_auth') ||
      key.startsWith('sb-') ||
      key.startsWith('supabase.auth') ||
      key.startsWith('eal_') ||
      key.startsWith('firebase:')
    )) keysToRemove.push(key);
  }
  keysToRemove.forEach(k => localStorage.removeItem(k));

  try {
    const { openDB } = require('idb');
    openDB('eatalyft_auth', 1).then((db: any) => {
      db.clear('session').catch(() => {});
    });
  } catch { /* ignore */ }
}

/**
 * Resolve role/status for a Firebase user.
 * Fast path: Firebase custom claims (set by /api/auth/set-role).
 * Fallback: /api/auth/me endpoint (reads session cookie).
 * Session fallback: mint a Firebase-backed web session, then read /api/auth/me.
 */
async function resolveProfile(fbUser: FBUser): Promise<{
  role: UserRole | null;
  status: AccountStatus;
  mustChangePassword: boolean;
}> {
  // Fast path: custom claims already in token
  const tokenResult = await fbUser.getIdTokenResult().catch(() => null);
  const claims = tokenResult?.claims;
  const claimRole   = claims?.role as UserRole | undefined;
  const claimStatus = claims?.status as AccountStatus | undefined;

  if (claimRole) {
    return {
      role:               claimRole,
      status:             claimStatus ?? 'active',
      mustChangePassword: (claims?.must_change_password as boolean) ?? false,
    };
  }

  // Mint the Firebase-backed session before asking the server for the
  // Firestore profile. This also resolves staff accounts without a users/{uid}
  // customer document.
  try {
    const idToken = await fbUser.getIdToken();
    const minted = await setSessionFromIdToken(idToken);
    if (minted) {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const { user: profile } = await res.json();
        if (profile?.role) {
          return {
            role:               profile.role as UserRole,
            status:             (profile.status ?? 'active') as AccountStatus,
            mustChangePassword: profile.mustChangePassword ?? false,
          };
        }
      }
    }
  } catch { /* Firebase session/profile endpoint unavailable */ }

  return { role: null, status: 'pending', mustChangePassword: false };
}

// ── Sign in ──────────────────────────────────────────────────────────────────

export async function signIn(
  email: string,
  password: string,
): Promise<{ user: AuthUser; error: null } | { user: null; error: string }> {
  try {
    const cred = await signInWithEmailAndPassword(
      firebaseAuth,
      email.trim().toLowerCase(),
      password
    );

    const fbUser = cred.user;
    const { role, status, mustChangePassword } = await resolveProfile(fbUser);

    if (status === 'suspended') {
      await fbSignOut(firebaseAuth);
      clearLocalAuth();
      return { user: null, error: 'Your account has been suspended. Contact support.' };
    }

    if (!role) {
      await fbSignOut(firebaseAuth);
      clearLocalAuth();
      return { user: null, error: 'Account has no role assigned. Contact support.' };
    }

    if (!isStaffRole(role) && status !== 'active') {
      await fbSignOut(firebaseAuth);
      clearLocalAuth();
      return {
        user: null,
        error: status === 'pending'
          ? 'Your account is pending approval. You will be notified once activated.'
          : 'Your account is incomplete. Please complete your profile first.',
      };
    }

    const idToken = await fbUser.getIdToken(true);

    return {
      user: {
        id:                 fbUser.uid,
        email:              fbUser.email ?? null,
        role,
        status,
        mustChangePassword,
        session:            { access_token: idToken },
      },
      error: null,
    };
  } catch (err: any) {
    const code = err?.code ?? '';
    const message =
      code === 'auth/user-not-found'      ? 'No account found with this email.' :
      code === 'auth/wrong-password'       ? 'Incorrect password.' :
      code === 'auth/invalid-credential'   ? 'Invalid email or password.' :
      code === 'auth/too-many-requests'    ? 'Too many attempts. Please try again later.' :
      code === 'auth/user-disabled'        ? 'This account has been disabled.' :
      err?.message || 'Sign in failed';
    return { user: null, error: message };
  }
}

// ── Send password reset ───────────────────────────────────────────────────────

export async function sendPasswordReset(
  email: string,
): Promise<{ error: string | null }> {
  const redirectTo =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/reset-password`
      : `${process.env.NEXT_PUBLIC_SITE_URL || 'https://eatalyft.cm'}/auth/reset-password`;

  try {
    await fbSendPasswordResetEmail(firebaseAuth, email.trim().toLowerCase(), {
      url: redirectTo,
      handleCodeInApp: false,
    });
    return { error: null };
  } catch (err: any) {
    return { error: err?.message ?? 'Failed to send reset email' };
  }
}

// ── Sign out ─────────────────────────────────────────────────────────────────

export async function signOut(): Promise<void> {
  try {
    await fbSignOut(firebaseAuth);
  } catch {
    // Firebase sign-out failed — continue clearing local state
  }
  clearLocalAuth();
  if (typeof window !== 'undefined') {
    fetch('/api/auth/session', { method: 'DELETE' }).catch(() => {});
  }
}

// ── Get current session ───────────────────────────────────────────────────────

export async function getCurrentSession(): Promise<AuthUser | null> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) return null;

  const { role, status, mustChangePassword } = await resolveProfile(fbUser);
  if (!role) return null;

  const idToken = await fbUser.getIdToken().catch(() => null);
  if (!idToken) return null;

  return {
    id:                 fbUser.uid,
    email:              fbUser.email ?? null,
    role,
    status,
    mustChangePassword,
    session:            { access_token: idToken },
  };
}

// ── Startup guard ─────────────────────────────────────────────────────────────

/**
 * Call on app startup before rendering any protected route.
 * Returns the current Firebase user's AuthUser, or null if not signed in.
 */
export async function validateOrClearSession(): Promise<AuthUser | null> {
  const fbUser = firebaseAuth.currentUser;
  if (!fbUser) return null;

  try {
    const { role, status, mustChangePassword } = await resolveProfile(fbUser);
    if (!role) { clearLocalAuth(); return null; }

    const idToken = await fbUser.getIdToken(true).catch(() => null);
    if (!idToken) { clearLocalAuth(); return null; }

    return {
      id:                 fbUser.uid,
      email:              fbUser.email ?? null,
      role,
      status:             status ?? 'active',
      mustChangePassword,
      session:            { access_token: idToken },
    };
  } catch {
    clearLocalAuth();
    return null;
  }
}

// ── Auth state listener ───────────────────────────────────────────────────────

export function onAuthStateChange(
  callback: (user: AuthUser | null) => void,
) {
  const unsubscribe = fbOnAuthStateChanged(firebaseAuth, async (fbUser) => {
    if (!fbUser) {
      clearLocalAuth();
      callback(null);
      return;
    }

    try {
      const { role, status, mustChangePassword } = await resolveProfile(fbUser);
      if (!role) { callback(null); return; }

      const idToken = await fbUser.getIdToken().catch(() => null);
      if (!idToken) { callback(null); return; }

      callback({
        id:                 fbUser.uid,
        email:              fbUser.email ?? null,
        role,
        status,
        mustChangePassword,
        session:            { access_token: idToken },
      });
    } catch {
      callback(null);
    }
  });

  return { data: { subscription: { unsubscribe } } };
}
