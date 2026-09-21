'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useAuth, useFirestore } from '@/firebase';
import { useAdmin } from '@/hooks/use-admin';
import { getDashboardForRole, getLoginPathForRoute } from '@/lib/role-routes';
import MaintenancePage from '@/app/maintenance/page';
import LoadingSpinner from '@/components/loading-spinner';
import { useNotifications } from '@/hooks/use-notifications';
import { useFCM } from '@/hooks/use-fcm';
import PWAInstallBanner from '@/components/PWAInstallBanner';
import SplashScreen from '@/components/SplashScreen';
import { supabase } from '@/lib/supabase/client';
import { resolveUserRole } from '@/lib/resolve-user-role';

const ROLE_ROUTE_MAP: Record<string, string[]> = {
  '/user/':       ['user', 'customer'],
  '/driver/':     ['driver'],
  '/vendor/':     ['vendor'],
  '/agent/':      ['agent'],
  '/dispatch/':   ['dispatch', 'dispatcher'],
  '/handyman/':   ['handyman'],
  '/nanny/':      ['nanny'],
  '/hotel/':      ['hotel', 'hotel_manager'],
  '/agency/':     ['agency', 'agency_manager'],
  '/station/':    ['sub_agent'],
  '/influencer/': ['influencer', 'creator'],
  '/creator/':    ['creator', 'influencer'],
  '/ledger/':     ['ledger', 'accountant'],
  '/admin/':      ['admin', 'superadmin', 'super_admin', 'superAdmin'],
};

function RoleGuard() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isUserLoading || !user) return;

    const requiredRoles = Object.entries(ROLE_ROUTE_MAP).find(([prefix]) =>
      pathname.startsWith(prefix)
    )?.[1];
    if (!requiredRoles) return;

    const verify = async () => {
      try {
        // ── Admin paths: trust the session JWT / Firebase custom claim only ──
        // Admins are stored in the `admins` Firestore collection, NOT in
        // Supabase `profiles`. Querying `profiles` for an admin would return
        // no row (or a customer row) and incorrectly kick them out.
        if (pathname.startsWith('/admin/')) {
          // The middleware already verified the __eatalyft_session cookie, so
          // if we reach here the session is valid. Trust it — do not redirect.
          return;
        }

        // ── All other portals: verify against Supabase profiles ─────────────
        let role = user.role ?? '';
        if (!role) {
          const { data } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.uid)
            .single();
          if (!data) {
            // No profile found — middleware handles auth redirects.
            // Never call signOut() here; it would trigger an auth loop.
            return;
          }
          role = (data as any)?.role ?? '';
        }

        if (role && !requiredRoles.includes(role)) {
          // Role mismatch — redirect without signing out.
          router.replace(getLoginPathForRoute(pathname));
        }
      } catch {}
    };

    verify();
  }, [user, isUserLoading, pathname, auth, router]);

  return null;
}

function PwaRedirect() {
  const { user, isUserLoading } = useUser();
  const { isAdmin } = useAdmin();
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();
  const didRedirect = useRef(false);

  useEffect(() => {
    didRedirect.current = false;
  }, [user?.uid, pathname]);

  useEffect(() => {
    if (pathname !== '/') return;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    // Only auto-redirect when the app is running as an installed PWA (standalone
    // mode). In a normal browser session the homepage is a public landing page —
    // authenticated users who visit '/' should see it like everyone else and
    // navigate intentionally via links or their dashboard bookmark.
    if (!isStandalone) return;

    const handleRedirect = async () => {
      if (isUserLoading || !user || didRedirect.current) return;
      didRedirect.current = true;

      if (isAdmin) { router.replace('/admin/dashboard'); return; }

      const role = await resolveUserRole(user, firestore).catch(() => 'customer');
      router.replace(getDashboardForRole(role));
    };

    handleRedirect();
  }, [user, isUserLoading, router, pathname, isAdmin]);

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
  const { isAdmin, isAccountant } = useAdmin();
  const [themeLoaded, setThemeLoaded]         = useState(false);
  const [maintenance, setMaintenance]         = useState<any>(null);
  const [maintenanceLoaded, setMainLoaded]    = useState(false);
  const [launch, setLaunch]                   = useState<any>(null);
  const [launchLoaded, setLaunchLoaded]       = useState(false);
  const pathname = usePathname();
  const router   = useRouter();

  useNotifications();
  useFCM();

  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  // ── Theme ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    const theme = localStorage.getItem('theme') || 'light';
    document.documentElement.classList.toggle('dark', theme === 'dark');
    setThemeLoaded(true);
  }, []);

  // ── Maintenance + Launch settings from Supabase ────────────────────────────
  useEffect(() => {
    let cancelled = false;

    const fetchSettings = async () => {
      try {
        const { data } = await supabase
          .from('app_settings')
          .select('key, value')
          .in('key', [
            'maintenance.enabled', 'maintenance.message',
            'launch.enabled', 'launch.targetDate',
          ]);

        if (cancelled) return;

        const map = Object.fromEntries((data || []).map((r: any) => [r.key, r.value]));

        setMaintenance({
          enabled: map['maintenance.enabled'] === 'true' || map['maintenance.enabled'] === true,
          message: map['maintenance.message'],
        });
        setLaunch({
          enabled: map['launch.enabled'] === 'true' || map['launch.enabled'] === true,
          targetDate: map['launch.targetDate'] ? new Date(map['launch.targetDate']) : null,
        });
      } catch {
        setMaintenance({ enabled: false });
        setLaunch({ enabled: false });
      } finally {
        if (!cancelled) {
          setMainLoaded(true);
          setLaunchLoaded(true);
        }
      }
    };

    fetchSettings();

    // Realtime subscription on app_settings
    const ch = supabase
      .channel('app-settings-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings' },
        () => fetchSettings(),
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(ch);
    };
  }, []);

  // ── Launch redirect ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!launchLoaded || isAdmin || isAccountant) return;
    const isLaunchActive  = launch?.enabled;
    const isStillCounting = launch?.targetDate && launch.targetDate > new Date();

    if (isLaunchActive && isStillCounting) {
      if (pathname !== '/launch') router.replace('/launch');
    } else if (pathname === '/launch') {
      router.replace('/');
    }
  }, [launch, launchLoaded, isAdmin, isAccountant, pathname, router]);

  const isPublicUnblockedPath =
    pathname === '/' ||
    pathname === '/launch' ||
    pathname === '/status' ||
    pathname.startsWith('/status/') ||
    pathname === '/blog' ||
    pathname.startsWith('/blog/') ||
    pathname === '/forgot-password' ||
    pathname === '/verify-email' ||
    pathname === '/session-expired' ||
    pathname.startsWith('/user/login') ||
    pathname.startsWith('/user/signup') ||
    pathname.startsWith('/driver/login') ||
    pathname.startsWith('/driver/signup') ||
    pathname.startsWith('/agent/login') ||
    pathname.startsWith('/agent/signup') ||
    pathname.startsWith('/admin/login') ||
    pathname.startsWith('/vendor/login') ||
    pathname.startsWith('/vendor/signup') ||
    pathname.startsWith('/agency/login') ||
    pathname.startsWith('/agency/signup') ||
    pathname.startsWith('/creator/login') ||
    pathname.startsWith('/creator/signup') ||
    pathname.startsWith('/dispatch/login') ||
    pathname.startsWith('/dispatch/signup') ||
    pathname.startsWith('/hotel/login') ||
    pathname.startsWith('/hotel/signup') ||
    pathname.startsWith('/handyman/login') ||
    pathname.startsWith('/handyman/signup') ||
    pathname.startsWith('/nanny/login') ||
    pathname.startsWith('/nanny/signup') ||
    pathname.startsWith('/station/login') ||
    pathname.startsWith('/station/signup') ||
    pathname.startsWith('/ledger/login') ||
    pathname.startsWith('/ledger/signup') ||
    pathname.startsWith('/realtor/login') ||
    pathname.startsWith('/admin/signup') ||
    pathname.startsWith('/auth/bootstrap') ||
    pathname.startsWith('/auth/reset-password') ||
    pathname.startsWith('/auth/confirm') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/admin/setup') ||
    // Public discovery pages (browsing without login; booking requires auth)
    pathname.startsWith('/bus') ||
    pathname.startsWith('/trips');

  const isLoading = (!maintenanceLoaded || !launchLoaded || !themeLoaded) && !isPublicUnblockedPath;

  if (isLoading) return <LoadingSpinner />;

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
