'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { useAdmin } from '@/hooks/use-admin';
import MaintenancePage from '@/app/maintenance/page';
import LoadingSpinner from '@/components/loading-spinner';
import InstallPrompt from '@/components/InstallPrompt';
import { useNotifications } from '@/hooks/use-notifications';

function PwaRedirect() {
  const { user, isUserLoading } = useUser();
  const { isAdmin } = useAdmin();
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    
    const handleRedirect = async () => {
        if (!isUserLoading && user && (pathname === '/' || pathname === '/login')) {
            if (!firestore) return;

            if (isAdmin) {
                router.replace('/admin/dashboard');
                return;
            }
            
            // Priority Role Check: Direct Collection Mapping
            const roles = ['agents', 'drivers', 'vendors', 'agencies', 'hotels'];
            for (const role of roles) {
                const docSnap = await getDoc(doc(firestore, role, user.uid));
                if (docSnap.exists()) {
                    let path = `/${role.replace('agencies', 'agency').replace('s', '')}/dashboard`;
                    // Manual override for special paths
                    if (role === 'hotels') path = '/hotel/dashboard';
                    
                    router.replace(path);
                    return;
                }
            }

            // Secondary Role Check: User Identity Meta-Role
            const userDocSnap = await getDoc(doc(firestore, 'users', user.uid));
            if (userDocSnap.exists()) {
                const role = userDocSnap.data().role;
                if (role === 'agency_manager' || role === 'sub_agent') {
                    router.replace('/agency/dashboard');
                    return;
                }
                if (role === 'hotel_manager') {
                    router.replace('/hotel/dashboard');
                    return;
                }
            }

            router.replace('/dashboard');
        }
    };

    if (isStandalone || localStorage.getItem('eatalyft_logged_in') === 'true') {
        handleRedirect();
    }
  }, [user, isUserLoading, router, pathname, firestore, isAdmin]);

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
  
  // Global foreground notification listener
  useNotifications();
  
  const maintenanceRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/maintenance', 'main');
  }, [firestore]);

  const launchRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/launch', 'countdown');
  }, [firestore]);

  const { data: maintenance, isLoading: isMainLoading } = useDoc(maintenanceRef);
  const { data: launch, isLoading: isLaunchLoading } = useDoc(launchRef);

  useEffect(() => {
    // Apply theme on mount
    const theme = localStorage.getItem('theme') || 'light';
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    setThemeLoaded(true);
  }, []);

  // Launch & Maintenance Redirection Logic
  useEffect(() => {
      if (isLaunchLoading || isAdmin || isAccountant) return;

      const isLaunchActive = launch?.enabled;
      const targetDate = launch?.targetDate?.toDate ? launch.targetDate.toDate() : (launch?.targetDate?.seconds ? new Date(launch.targetDate.seconds * 1000) : null);
      const isStillCounting = targetDate && targetDate > new Date();

      if (isLaunchActive && isStillCounting) {
          if (pathname !== '/launch') {
              router.replace('/launch');
          }
      } else if (pathname === '/launch') {
          // If launch ended or disabled but we are on the page, go home
          router.replace('/');
      }
  }, [launch, isLaunchLoading, isAdmin, isAccountant, pathname, router]);

  // Optimized for Verification Bots: Do not block the landing page with a spinner
  if ((isMainLoading || isLaunchLoading || !themeLoaded) && pathname !== '/' && pathname !== '/launch') {
    return <LoadingSpinner />;
  }

  if (maintenance?.enabled && !isAdmin && !isAccountant) {
     return <MaintenancePage />;
  }
  
  return (
    <>
      <PwaRedirect />
      <InstallPrompt />
      {children}
    </>
  );
}
