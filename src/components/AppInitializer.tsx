'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { useAuth } from '@/firebase';
import { useAdmin } from '@/hooks/use-admin';
import MaintenancePage from '@/app/maintenance/page';
import LoadingSpinner from '@/components/loading-spinner';
import { useNotifications } from '@/hooks/use-notifications';
import { useFCM } from '@/hooks/use-fcm';
import PWAInstallBanner from '@/components/PWAInstallBanner';
import SplashScreen from '@/components/SplashScreen';

/**
 * Maps URL prefixes to the required role(s).
 * If a user on a protected prefix doesn't have the right role, they are signed out.
 */
const ROLE_ROUTE_MAP: Record<string, string[]> = {
  '/driver/': ['driver'],
  '/vendor/': ['vendor'],
  '/agent/': ['agent'],
  '/dispatch/': ['dispatch'],
  '/handyman/': ['handyman'],
  '/nanny/': ['nanny'],
  '/hotel/': ['hotel_manager'],
  '/agency/': ['agency_manager', 'sub_agent'],
  '/influencer/': ['influencer'],
  '/admin/': ['admin'],
};

function RoleGuard() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isUserLoading || !user || !firestore) return;

    const requiredRoles = Object.entries(ROLE_ROUTE_MAP).find(([prefix]) =>
      pathname.startsWith(prefix)
    )?.[1];

    if (!requiredRoles) return;

    const verify = async () => {
      try {
        const snap = await getDoc(doc(firestore, 'users', user.uid));
        if (!snap.exists()) {
          if (auth) await auth.signOut();
          router.replace('/');
          return;
        }
        const role = snap.data().role || 'user';
        if (!requiredRoles.includes(role)) {
          if (auth) await auth.signOut();
          router.replace('/');
        }
      } catch { /* silently skip on network errors */ }
    };

    verify();
  }, [user, isUserLoading, firestore, pathname, auth, router]);

  return null;
}

/**
 * PwaRedirect — routes a logged-in user from the root "/" to their dashboard.
 *
 * Fires when:
 *   - App is in PWA standalone mode, OR
 *   - The user was previously logged in (eatalyft_logged_in flag in localStorage)
 *
 * IMPORTANT DESIGN RULES:
 *   1. Only redirects from "/" — never from "/login" or any other path.
 *      The login page owns its own "already signed in" redirect via isRedirectingRef.
 *      Having both fire simultaneously causes a double-redirect race that appears
 *      as a page reload loop.
 *   2. Uses a didRedirect ref to fire exactly once per (uid, pathname) pair.
 *      Without this, the effect re-fires on every hourly token refresh, producing
 *      repeated Firestore reads and spurious router.replace() calls.
 *   3. The eatalyft_logged_in flag is cleared in logout.ts SESSION_KEYS so it
 *      is always wiped during logout, even when window.location.replace() fires
 *      before onIdTokenChanged(null) can update React state.
 */
function PwaRedirect() {
  const { user, isUserLoading } = useUser();
  const { isAdmin } = useAdmin();
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();
  const didRedirect = useRef(false);

  // Reset the one-shot guard whenever the authenticated user or current path changes
  // so a new login or navigation always gets a fresh redirect evaluation.
  useEffect(() => {
    didRedirect.current = false;
  }, [user?.uid, pathname]);

  useEffect(() => {
    // Only redirect from the root path.
    // /login — handled by the login page's own isRedirectingRef guard.
    // /app-entry — handled by the app-entry page's own didRedirect guard.
    if (pathname !== '/') return;

    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    const isLoggedInCache = localStorage.getItem('eatalyft_logged_in') === 'true';

    // Only run for PWA launches or sessions where the user was previously logged in.
    if (!isStandalone && !isLoggedInCache) return;

    const handleRedirect = async () => {
      if (isUserLoading || !user || !firestore) return;
      if (didRedirect.current) return;
      didRedirect.current = true;

      if (isAdmin) {
        router.replace('/admin/dashboard');
        return;
      }

      try {
        const snap = await getDoc(doc(firestore, 'users', user.uid));
        const role = snap.exists() ? (snap.data()?.role as string | undefined) ?? 'user' : 'user';

        switch (role) {
          case 'admin':          router.replace('/admin/dashboard');    break;
          case 'dispatch':       router.replace('/dispatch/dashboard'); break;
          case 'agent':          router.replace('/agent/dashboard');    break;
          case 'driver':         router.replace('/driver/dashboard');   break;
          case 'vendor':         router.replace('/vendor/dashboard');   break;
          case 'handyman':       router.replace('/handyman/dashboard'); break;
          case 'nanny':          router.replace('/nanny/dashboard');    break;
          case 'hotel_manager':  router.replace('/hotel/dashboard');    break;
          case 'agency_manager':
          case 'sub_agent':      router.replace('/agency/dashboard');   break;
          case 'influencer':     router.replace('/influencer/dashboard'); break;
          default:               router.replace('/dashboard');
        }
      } catch {
        router.replace('/dashboard');
      }
    };

    handleRedirect();
  }, [user, isUserLoading, router, pathname, firestore, isAdmin]);

  // Keep the logged_in flag in sync with the Firebase auth state.
  useEffect(() => {
    if (user) {
      localStorage.setItem('eatalyft_logged_in', 'true');
    } else if (!isUserLoading) {
      localStorage.removeItem('eatalyft_logged_in');
    }
  }, [user, isUserLoading]);

  return null;
}

export default function AppInitializer({ children }: { children: React.ReactNode }) {
  const firestore = useFirestore();
  const { isAdmin, isAccountant } = useAdmin();
  const [themeLoaded, setThemeLoaded] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  
  // Initialize Global Comms
  useNotifications();
  // Initialize FCM token saving (persists across sessions for push notifications)
  useFCM();

  // Register service worker for offline support and caching
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);
  
  const maintenanceRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/maintenance', 'main');
  }, [firestore]);

  const launchRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/launch', 'countdown');
  }, [firestore]);

  const { data: maintenance, isLoading: isMainLoading } = useDoc<any>(maintenanceRef);
  const { data: launch, isLoading: isLaunchLoading } = useDoc<any>(launchRef);

  useEffect(() => {
    const theme = localStorage.getItem('theme') || 'light';
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    setThemeLoaded(true);
  }, []);

  useEffect(() => {
      if (isLaunchLoading || isAdmin || isAccountant) return;

      const isLaunchActive = launch?.enabled;
      const targetDate = launch?.targetDate?.toDate ? launch.targetDate.toDate() : (launch?.targetDate?.seconds ? new Date(launch.targetDate.seconds * 1000) : null);
      const isStillCounting = targetDate && targetDate > new Date();

      if (isLaunchActive && isStillCounting) {
          if (pathname !== '/launch') router.replace('/launch');
      } else if (pathname === '/launch') {
          router.replace('/');
      }
  }, [launch, isLaunchLoading, isAdmin, isAccountant, pathname, router]);

  const isPublicUnblockedPath =
    pathname === '/' ||
    pathname === '/launch' ||
    pathname === '/status' ||
    pathname.startsWith('/status/') ||
    pathname === '/blog' ||
    pathname.startsWith('/blog/') ||
    // Auth pages must never be blocked by the maintenance/launch loader —
    // slow or failing Firestore reads for unauthenticated users would
    // leave the login form invisible indefinitely.
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/forgot-password' ||
    pathname === '/verify-email' ||
    pathname === '/session-expired' ||
    pathname.startsWith('/login/') ||
    pathname.startsWith('/signup/') ||
    pathname === '/driver/login' ||
    pathname === '/agent/login' ||
    pathname === '/vendor/login' ||
    pathname === '/admin/login';
  if ((isMainLoading || isLaunchLoading || !themeLoaded) && !isPublicUnblockedPath) {
    return <LoadingSpinner />;
  }

  if (maintenance?.enabled && !isAdmin && !isAccountant && !isPublicUnblockedPath) {
     return <MaintenancePage />;
  }
  
  return (
    <>
      {!isPublicUnblockedPath && <SplashScreen />}
      <PwaRedirect />
      <RoleGuard />
      {children}
      <PWAInstallBanner />
    </>
  );
}
