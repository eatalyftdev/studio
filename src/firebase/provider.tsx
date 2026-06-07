'use client';

import React, {
  DependencyList,
  createContext,
  useContext,
  ReactNode,
  useMemo,
  useState,
  useEffect,
  useCallback,
} from 'react';
import type { Firestore } from '@firebase/firestore';
import { supabase } from '@/lib/supabase/client';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';
import { setSessionFromIdToken, clearSessionCookie } from '@/lib/session-client';

// ─── Compatibility user type (mirrors Firebase User API) ─────────────────────
export interface CompatUser {
  uid: string;
  id: string;
  email: string | null;
  displayName: string | null;
  phoneNumber: string | null;
  emailVerified: boolean;
  photoURL: string | null;
  role?: string;
  status?: string;
  user_metadata: Record<string, any>;
  app_metadata: Record<string, any>;
  providerData: Array<{ providerId: string; uid: string }>;
  tenantId: string | null;
  getIdToken: () => Promise<string>;
}

// ─── Compatibility auth type ─────────────────────────────────────────────────
export interface CompatAuth {
  currentUser: CompatUser | null;
  signOut: () => Promise<void>;
}

// ─── Context state ────────────────────────────────────────────────────────────
export interface FirebaseContextState {
  areServicesAvailable: boolean;
  firebaseApp: null;
  firestore: Firestore | null;
  auth: CompatAuth | null;
  analytics: null;
  user: CompatUser | null;
  isUserLoading: boolean;
  userError: Error | null;
  reauthenticate: (password: string) => Promise<void>;
}

// ─── Hook return types (maintain backward compat surface) ────────────────────
export interface FirebaseServicesAndUser {
  firebaseApp: null;
  firestore: Firestore | null;
  auth: CompatAuth | null;
  analytics: null;
  user: CompatUser | null;
  isUserLoading: boolean;
  userError: Error | null;
  reauthenticate: (password: string) => Promise<void>;
}

export interface UserHookResult {
  user: CompatUser | null;
  isUserLoading: boolean;
  userError: Error | null;
  reauthenticate: (password: string) => Promise<void>;
}

interface FirebaseProviderProps {
  children: ReactNode;
  firestore?: Firestore | null;
  firebaseApp?: any;
  auth?: any;
}

// ─── Build a CompatUser from a Supabase session ───────────────────────────────
async function buildCompatUser(
  supabaseUser: any,
  accessToken: string,
): Promise<CompatUser> {
  const meta = supabaseUser.user_metadata || {};

  // Try fetching profile data (role, status, displayName, phone, photoURL)
  let profile: any = {};
  try {
    const { data } = await supabase
      .from('profiles')
      .select('role, status, display_name, phone, photo_url')
      .eq('id', supabaseUser.id)
      .single();
    if (data) profile = data;
  } catch {}

  return {
    uid: supabaseUser.id,
    id: supabaseUser.id,
    email: supabaseUser.email ?? null,
    displayName: profile.display_name ?? meta.display_name ?? meta.full_name ?? null,
    phoneNumber: profile.phone ?? meta.phone ?? supabaseUser.phone ?? null,
    emailVerified: !!supabaseUser.email_confirmed_at,
    photoURL: profile.photo_url ?? meta.avatar_url ?? null,
    role: profile.role ?? meta.role,
    status: profile.status ?? 'active',
    user_metadata: meta,
    app_metadata: supabaseUser.app_metadata || {},
    providerData: [{ providerId: 'supabase', uid: supabaseUser.id }],
    tenantId: null,
    getIdToken: async () => accessToken,
  };
}

// ─── Context ──────────────────────────────────────────────────────────────────
export const FirebaseContext = createContext<FirebaseContextState | undefined>(undefined);

// ─── Provider ─────────────────────────────────────────────────────────────────
export const FirebaseProvider: React.FC<FirebaseProviderProps> = ({
  children,
  firestore = null,
}) => {
  const [user, setUser]             = useState<CompatUser | null>(null);
  const [isUserLoading, setLoading] = useState(true);
  const [userError, setError]       = useState<Error | null>(null);

  const reauthenticate = useCallback(async (password: string) => {
    if (!user?.email) throw new Error('User not logged in or email not available.');
    const { error } = await supabase.auth.signInWithPassword({
      email: user.email,
      password,
    });
    if (error) throw error;
  }, [user]);

  // ── Auth state listener ────────────────────────────────────────────────────
  useEffect(() => {
    setLoading(true);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      try {
        if (session?.user) {
          const compat = await buildCompatUser(session.user, session.access_token);
          setUser(compat);
          setError(null);
          // Sync session cookie (best-effort: pass Supabase JWT as the token)
          try {
            await setSessionFromIdToken(session.access_token);
          } catch {}
        } else {
          setUser(null);
          try { await clearSessionCookie(); } catch {}
        }
      } catch (e: any) {
        setError(e);
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    // Restore existing session on mount
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) setLoading(false);
      // onAuthStateChange fires INITIAL_SESSION which already handles the session case
    });

    return () => subscription.unsubscribe();
  }, []);

  const compatAuth = useMemo<CompatAuth>(() => ({
    currentUser: user,
    signOut: () => supabase.auth.signOut().then(() => {}),
  }), [user]);

  const contextValue = useMemo((): FirebaseContextState => ({
    areServicesAvailable: true,
    firebaseApp: null,
    firestore: firestore ?? null,
    auth: compatAuth,
    analytics: null,
    user,
    isUserLoading,
    userError,
    reauthenticate,
  }), [firestore, compatAuth, user, isUserLoading, userError, reauthenticate]);

  return (
    <FirebaseContext.Provider value={contextValue}>
      <FirebaseErrorListener />
      {children}
    </FirebaseContext.Provider>
  );
};

// ─── Hooks ────────────────────────────────────────────────────────────────────

export const useFirebase = (): FirebaseServicesAndUser => {
  const context = useContext(FirebaseContext);
  if (!context) throw new Error('useFirebase must be used within a FirebaseProvider.');
  return {
    firebaseApp: context.firebaseApp,
    firestore: context.firestore,
    auth: context.auth,
    analytics: context.analytics,
    user: context.user,
    isUserLoading: context.isUserLoading,
    userError: context.userError,
    reauthenticate: context.reauthenticate,
  };
};

export const useAuth = (): CompatAuth => {
  const { auth } = useFirebase();
  if (!auth) throw new Error('Auth not available.');
  return auth;
};

export const useFirestore = (): Firestore => {
  const context = useContext(FirebaseContext);
  if (!context?.firestore) throw new Error('Firestore not available. Check FirebaseProvider props.');
  return context.firestore;
};

export const useAnalytics = (): null => null;

export const useFirebaseApp = (): null => null;

type MemoFirebase<T> = T & { __memo?: boolean };

export function useMemoFirebase<T>(factory: () => T, deps: DependencyList): T | MemoFirebase<T> {
  const memoized = useMemo(factory, deps);
  if (typeof memoized !== 'object' || memoized === null) return memoized;
  (memoized as MemoFirebase<T>).__memo = true;
  return memoized;
}

export const useUser = (): UserHookResult => {
  const { user, isUserLoading, userError, reauthenticate } = useFirebase();
  return { user, isUserLoading, userError, reauthenticate };
};
