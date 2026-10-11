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
import {
  onAuthStateChanged,
  signOut as fbSignOut,
  reauthenticateWithCredential,
  EmailAuthProvider,
  type User as FirebaseUser,
} from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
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

// ─── Build a CompatUser from a Firebase User ─────────────────────────────────
async function buildCompatUser(fbUser: FirebaseUser): Promise<CompatUser> {
  let role: string | undefined;
  let status = 'active';
  let displayName  = fbUser.displayName;
  let phoneNumber  = fbUser.phoneNumber;
  let photoURL     = fbUser.photoURL;
  let extraMeta: Record<string, any> = {};

  // Fast path: custom claims in token
  try {
    const tokenResult = await fbUser.getIdTokenResult();
    const claims = tokenResult.claims ?? {};
    role     = claims.role as string | undefined;
    status   = (claims.status as string) ?? 'active';
    extraMeta = { ...claims };
  } catch {}

  // Fallback: /api/auth/me (reads session cookie)
  if (!role) {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const { user: p } = await res.json();
        if (p) {
          role        = p.role;
          status      = p.status ?? 'active';
          displayName = displayName ?? p.displayName;
          phoneNumber = phoneNumber ?? p.phoneNumber;
          photoURL    = photoURL ?? p.photoURL;
        }
      }
    } catch {}
  }

  // Last resort: Supabase profiles table (legacy migration data)
  if (!role) {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('role, status, display_name, phone, photo_url')
        .or(`id.eq.${fbUser.uid},firebase_uid.eq.${fbUser.uid}`)
        .single();
      if (data) {
        const p = data as any;
        role        = p.role;
        status      = p.status ?? 'active';
        displayName = displayName ?? p.display_name;
        phoneNumber = phoneNumber ?? p.phone;
        photoURL    = photoURL ?? p.photo_url;
      }
    } catch {}
  }

  return {
    uid:           fbUser.uid,
    id:            fbUser.uid,
    email:         fbUser.email ?? null,
    displayName:   displayName ?? null,
    phoneNumber:   phoneNumber ?? null,
    emailVerified: fbUser.emailVerified,
    photoURL:      photoURL ?? null,
    role,
    status,
    user_metadata: { display_name: displayName, phone: phoneNumber, avatar_url: photoURL, ...extraMeta },
    app_metadata:  { role, status, ...extraMeta },
    providerData:  fbUser.providerData.map(p => ({ providerId: p.providerId, uid: p.uid })),
    tenantId:      fbUser.tenantId,
    getIdToken:    () => fbUser.getIdToken(),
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
    if (!firebaseAuth) throw new Error('Firebase authentication is not configured.');
    const fbUser = firebaseAuth.currentUser;
    if (!fbUser?.email) throw new Error('User not logged in or email not available.');
    const credential = EmailAuthProvider.credential(fbUser.email, password);
    await reauthenticateWithCredential(fbUser, credential);
  }, []);

  // ── Auth state listener ────────────────────────────────────────────────────
  useEffect(() => {
    if (!firebaseAuth) {
      setLoading(false);
      return;
    }

    setLoading(true);

    // Track whether this is the very first onAuthStateChanged emission.
    // Firebase Auth restores state from IndexedDB asynchronously; the first
    // emission can be null even when the user is genuinely logged in. We give
    // it a brief grace period before treating null as "genuinely signed out".
    let initialLoad = true;
    // Track whether we've already minted a session cookie for this session
    // to avoid re-minting on token refresh (which triggers onAuthStateChanged).
    let hasMintedCookie = false;

    const unsubscribe = onAuthStateChanged(firebaseAuth, async (fbUser) => {
      try {
        if (fbUser) {
          initialLoad = false;
          const compat = await buildCompatUser(fbUser);
          setUser(compat);
          setError(null);

          // Sync session cookie with Firebase ID token — ONLY on first login,
          // not on token refresh (which also triggers onAuthStateChanged).
          // The login page already minted the cookie with the correct portal role.
          // Check if session cookie already exists to avoid re-minting on page reload/token refresh.
          if (!hasMintedCookie) {
            const hasSessionCookie = document.cookie.split('; ').some(row => row.startsWith('__eatalyft_session='));
            if (!hasSessionCookie) {
              hasMintedCookie = true;
              try {
                const idToken = await fbUser.getIdToken();
                await setSessionFromIdToken(idToken);
              } catch {}
            } else {
              hasMintedCookie = true;
            }
          }
        } else {
          // On initial load: Firebase may emit null before restoring auth from
          // IndexedDB. Check whether there is still a valid server session
          // before clearing the cookie, so we do not log the user out on a
          // cold page load just because Firebase hasn't hydrated yet.
          if (initialLoad) {
            initialLoad = false;
            // Give Firebase's IndexedDB restore a tick to complete; if it
            // succeeds the listener fires again with the user, so we do nothing
            // special here — just mark loading done and wait for the next event.
            setUser(null);
            // Do NOT clear the session cookie on first-load null — the cookie
            // is verified by the middleware server-side on every request.
          } else {
            // This is a genuine sign-out (user clicked logout or token revoked)
            setUser(null);
            hasMintedCookie = false;
            try { await clearSessionCookie(); } catch {}
          }
        }
      } catch (e: any) {
        setError(e);
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const compatAuth = useMemo<CompatAuth>(() => ({
    currentUser: user,
    signOut: async () => {
      await fbSignOut(firebaseAuth);
      await fetch('/api/auth/session', { method: 'DELETE' }).catch(() => {});
    },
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
