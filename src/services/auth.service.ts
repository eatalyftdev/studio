/**
 * Centralized auth service for all 15 EataLyft user roles.
 * Handles stale-session detection, role extraction from JWT,
 * profile fallback, and PWA resume validation.
 */

import { supabase } from '@/lib/supabase/client';
import type { Session, User } from '@supabase/supabase-js';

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
  session:            Session;
}

// ── Role classification ───────────────────────────────────────────────────────

/**
 * Staff roles can log in regardless of status (pending = setup incomplete,
 * not "awaiting external approval"). They see a banner until activated.
 */
export const STAFF_ROLES: UserRole[] = [
  'superadmin', 'admin', 'accountant', 'dispatch',
  'agency_owner', 'sub_agent',
];

/**
 * External / partner roles must have status=active to log in.
 * pending = awaiting admin approval → block with a friendly message.
 */
export const REQUIRES_ACTIVE_ROLES: UserRole[] = [
  'driver', 'agent', 'handyman', 'nanny', 'maid',
  'hotel', 'vendor', 'influencer', 'creator', 'customer',
];

export function isStaffRole(role: UserRole): boolean {
  return STAFF_ROLES.includes(role);
}

// ── Role → home route map (mirrors middleware ROLE_DASHBOARD) ────────────────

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

/** Clear all Supabase / EataLyft auth keys from localStorage + IndexedDB. */
export function clearLocalAuth(): void {
  if (typeof window === 'undefined') return;

  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (
      key && (
        key.startsWith('eatalyft_auth') ||
        key.startsWith('sb-') ||
        key.startsWith('supabase.auth')
      )
    ) keysToRemove.push(key);
  }
  keysToRemove.forEach(k => localStorage.removeItem(k));

  // Also wipe IndexedDB store if available
  try {
    const { openDB } = require('idb');
    openDB('eatalyft_auth', 1).then((db: any) => {
      db.clear('session').catch(() => {});
    });
  } catch { /* ignore */ }
}

/**
 * Extract role/status from JWT app_metadata (populated by the custom hook).
 * Falls back to a direct profiles query if the hook hasn't fired yet.
 */
async function resolveProfile(user: User): Promise<{
  role: UserRole | null;
  status: AccountStatus;
  mustChangePassword: boolean;
}> {
  // Fast path — hook has already injected claims into JWT
  const role               = user.app_metadata?.role as UserRole | undefined;
  const status             = user.app_metadata?.status as AccountStatus | undefined;
  const mustChangePassword = user.app_metadata?.must_change_password as boolean | undefined;

  if (role && status) {
    return { role, status, mustChangePassword: mustChangePassword ?? false };
  }

  // Slow path — hook not yet registered; fetch from profiles table
  try {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, status, must_change_password')
      .eq('id', user.id)
      .single();

    if (profile) {
      const p = profile as any;
      return {
        role:               p.role as UserRole,
        status:             (p.status ?? 'pending') as AccountStatus,
        mustChangePassword: p.must_change_password ?? false,
      };
    }
  } catch { /* network error — handled below */ }

  return { role: null, status: 'pending', mustChangePassword: false };
}

// ── Sign in ──────────────────────────────────────────────────────────────────

export async function signIn(
  email: string,
  password: string,
): Promise<{ user: AuthUser; error: null } | { user: null; error: string }> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error || !data.session || !data.user) {
    return { user: null, error: error?.message ?? 'Sign in failed' };
  }

  const { role, status, mustChangePassword } = await resolveProfile(data.user);

  // Always block suspended accounts
  if (status === 'suspended') {
    await supabase.auth.signOut({ scope: 'local' });
    clearLocalAuth();
    return { user: null, error: 'Your account has been suspended. Contact support.' };
  }

  if (!role) {
    await supabase.auth.signOut({ scope: 'local' });
    clearLocalAuth();
    return { user: null, error: 'Account has no role assigned. Contact support.' };
  }

  // External/partner roles need active status
  if (!isStaffRole(role) && status !== 'active') {
    await supabase.auth.signOut({ scope: 'local' });
    clearLocalAuth();
    return {
      user: null,
      error: status === 'pending'
        ? 'Your account is pending approval. You will be notified once activated.'
        : 'Your account is incomplete. Please complete your profile first.',
    };
  }

  // Staff with pending status: let them in — dashboard will show a setup banner
  return {
    user: {
      id:                 data.user.id,
      email:              data.user.email ?? null,
      role,
      status,
      mustChangePassword,
      session:            data.session,
    },
    error: null,
  };
}

// ── Send password reset ───────────────────────────────────────────────────────

export async function sendPasswordReset(
  email: string,
): Promise<{ error: string | null }> {
  const redirectTo =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/reset-password`
      : '/auth/reset-password';

  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  return { error: error?.message ?? null };
}

// ── Sign out ─────────────────────────────────────────────────────────────────

export async function signOut(): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Session may already be gone on the server — clear local state anyway
  } finally {
    clearLocalAuth();
  }
}

// ── Get current session ───────────────────────────────────────────────────────

export async function getCurrentSession(): Promise<AuthUser | null> {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session) return null;

  // Validates JWT against server — catches stale / purged sessions
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    clearLocalAuth();
    return null;
  }

  const { role, status, mustChangePassword } = await resolveProfile(user);
  if (!role) return null;

  return { id: user.id, email: user.email ?? null, role, status, mustChangePassword, session };
}

// ── Startup guard ─────────────────────────────────────────────────────────────

/**
 * Call on app startup before rendering any protected route.
 * Aggressively clears stale tokens so users land on login
 * instead of a broken auth loop.
 */
export async function validateOrClearSession(): Promise<AuthUser | null> {
  // Nothing stored locally — skip the round trip
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('eatalyft_auth_session');
    if (!stored) return null;
  }

  try {
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !session) {
      clearLocalAuth();
      return null;
    }

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) {
      // Any error (session_not_found, JWT expired, 403) → clear and restart
      clearLocalAuth();
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      return null;
    }
    if (!user) {
      clearLocalAuth();
      return null;
    }

    const role   = user.app_metadata?.role as UserRole | undefined;
    const status = user.app_metadata?.status as AccountStatus | undefined;

    if (!role) {
      // Hook may not have run yet — fetch from profiles
      const { data: profile } = await supabase
        .from('profiles')
        .select('role, status, must_change_password')
        .eq('id', user.id)
        .single();

      if (!profile) { clearLocalAuth(); return null; }

      const p2 = profile as any;
      return {
        id:                 user.id,
        email:              user.email ?? null,
        role:               p2.role as UserRole,
        status:             p2.status as AccountStatus,
        mustChangePassword: p2.must_change_password ?? false,
        session,
      };
    }

    return {
      id:                 user.id,
      email:              user.email ?? null,
      role,
      status:             status ?? 'active',
      mustChangePassword: user.app_metadata?.must_change_password ?? false,
      session,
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
  return supabase.auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_OUT') {
      clearLocalAuth();
      callback(null);
      return;
    }

    if (
      event === 'TOKEN_REFRESHED' ||
      event === 'SIGNED_IN'       ||
      event === 'USER_UPDATED'
    ) {
      if (!session?.user) { callback(null); return; }

      const { role, status, mustChangePassword } = await resolveProfile(session.user);
      if (!role) { callback(null); return; }

      callback({
        id:                 session.user.id,
        email:              session.user.email ?? null,
        role,
        status,
        mustChangePassword,
        session,
      });
    }
  });
}
