'use client';

import React, { DependencyList, createContext, useContext, ReactNode, useMemo, useState, useEffect } from 'react';
import { FirebaseApp } from 'firebase/app';
import { Firestore } from 'firebase/firestore';
import { Auth, User, onIdTokenChanged, reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth';
import { Analytics } from 'firebase/analytics';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener'
import { initializeAnalytics } from '@/firebase';
import { setSessionFromIdToken, clearSessionCookie } from '@/lib/session-client';

interface FirebaseProviderProps {
  children: ReactNode;
  firebaseApp: FirebaseApp;
  firestore: Firestore;
  auth: Auth;
}

// Internal state for user authentication
interface UserAuthState {
  user: User | null;
  isUserLoading: boolean;
  userError: Error | null;
}

// Combined state for the Firebase context
export interface FirebaseContextState {
  areServicesAvailable: boolean; // True if core services (app, firestore, auth instance) are provided
  firebaseApp: FirebaseApp | null;
  firestore: Firestore | null;
  auth: Auth | null; // The Auth service instance
  analytics: Analytics | null;
  // User authentication state
  user: User | null;
  isUserLoading: boolean; // True during initial auth check
  userError: Error | null; // Error from auth listener
  reauthenticate: (password: string) => Promise<void>;
}

// Return type for useFirebase()
export interface FirebaseServicesAndUser {
  firebaseApp: FirebaseApp;
  firestore: Firestore;
  auth: Auth;
  analytics: Analytics | null;
  user: User | null;
  isUserLoading: boolean;
  userError: Error | null;
  reauthenticate: (password: string) => Promise<void>;
}

// Return type for useUser() - specific to user auth state
export interface UserHookResult { 
  user: User | null;
  isUserLoading: boolean;
  userError: Error | null;
  reauthenticate: (password: string) => Promise<void>;
}

// React Context
export const FirebaseContext = createContext<FirebaseContextState | undefined>(undefined);

/**
 * FirebaseProvider manages and provides Firebase services and user authentication state.
 */
export const FirebaseProvider: React.FC<FirebaseProviderProps> = ({
  children,
  firebaseApp,
  firestore,
  auth,
}) => {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [userAuthState, setUserAuthState] = useState<UserAuthState>({
    user: null,
    isUserLoading: true, // Start loading until first auth event
    userError: null,
  });
  
  const reauthenticate = async (password: string) => {
    if (!userAuthState.user || !userAuthState.user.email) {
      throw new Error("User not logged in or email not available.");
    }
    const credential = EmailAuthProvider.credential(userAuthState.user.email, password);
    await reauthenticateWithCredential(userAuthState.user, credential);
  };

  // Initialize Analytics
  useEffect(() => {
    initializeAnalytics(firebaseApp).then(setAnalytics);
  }, [firebaseApp]);

  // Effect to subscribe to Firebase auth state changes
  useEffect(() => {
    if (!auth) { // If no Auth service instance, cannot determine user state
      setUserAuthState({ user: null, isUserLoading: false, userError: new Error("Auth service not provided.") });
      return;
    }

    setUserAuthState({ user: null, isUserLoading: true, userError: null }); // Reset on auth instance change

    // onIdTokenChanged fires on:
    //   - initial auth restore           → sync session cookie
    //   - sign-in / sign-up              → mint session cookie
    //   - hourly token refresh           → refresh session cookie
    //   - sign-out                       → clear session cookie
    // This single subscription replaces wiring 14 individual login pages.
    const unsubscribe = onIdTokenChanged(
      auth,
      async (firebaseUser) => {
        setUserAuthState({ user: firebaseUser, isUserLoading: false, userError: null });
        if (firebaseUser) {
          try {
            const idToken = await firebaseUser.getIdToken();
            await setSessionFromIdToken(idToken);
          } catch (e) {
            console.warn('[FirebaseProvider] Failed to sync session cookie:', e);
          }
        } else {
          // No user — make sure any stale cookie is cleared.
          await clearSessionCookie();
        }
      },
      (error) => { // Auth listener error
        console.error("FirebaseProvider: onIdTokenChanged error:", error);
        setUserAuthState({ user: null, isUserLoading: false, userError: error });
      }
    );
    return () => unsubscribe(); // Cleanup
  }, [auth]); // Depends on the auth instance

  // Memoize the context value
  const contextValue = useMemo((): FirebaseContextState => {
    const servicesAvailable = !!(firebaseApp && firestore && auth);
    return {
      areServicesAvailable: servicesAvailable,
      firebaseApp: servicesAvailable ? firebaseApp : null,
      firestore: servicesAvailable ? firestore : null,
      auth: servicesAvailable ? auth : null,
      analytics,
      user: userAuthState.user,
      isUserLoading: userAuthState.isUserLoading,
      userError: userAuthState.userError,
      reauthenticate,
    };
  }, [firebaseApp, firestore, auth, analytics, userAuthState]);

  return (
    <FirebaseContext.Provider value={contextValue}>
      <FirebaseErrorListener />
      {children}
    </FirebaseContext.Provider>
  );
};

/**
 * Hook to access core Firebase services and user authentication state.
 * Throws error if core services are not available or used outside provider.
 */
export const useFirebase = (): FirebaseServicesAndUser => {
  const context = useContext(FirebaseContext);

  if (context === undefined) {
    throw new Error('useFirebase must be used within a FirebaseProvider.');
  }

  if (!context.areServicesAvailable || !context.firebaseApp || !context.firestore || !context.auth) {
    throw new Error('Firebase core services not available. Check FirebaseProvider props.');
  }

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

/** Hook to access Firebase Auth instance. */
export const useAuth = (): Auth => {
  const { auth } = useFirebase();
  return auth;
};

/** Hook to access Firestore instance. */
export const useFirestore = (): Firestore => {
  const { firestore } = useFirebase();
  return firestore;
};

/** Hook to access Analytics instance. */
export const useAnalytics = (): Analytics | null => {
  const { analytics } = useFirebase();
  return analytics;
};

/** Hook to access Firebase App instance. */
export const useFirebaseApp = (): FirebaseApp => {
  const { firebaseApp } = useFirebase();
  return firebaseApp;
};

type MemoFirebase <T> = T & {__memo?: boolean};

export function useMemoFirebase<T>(factory: () => T, deps: DependencyList): T | (MemoFirebase<T>) {
  const memoized = useMemo(factory, deps);
  
  if(typeof memoized !== 'object' || memoized === null) return memoized;
  (memoized as MemoFirebase<T>).__memo = true;
  
  return memoized;
}

/**
 * Hook specifically for accessing the authenticated user's state.
 * This provides the User object, loading status, and any auth errors.
 * @returns {UserHookResult} Object with user, isUserLoading, userError.
 */
export const useUser = (): UserHookResult => { 
  const { user, isUserLoading, userError, reauthenticate } = useFirebase(); 
  return { user, isUserLoading, userError, reauthenticate };
};
