'use client';

import React from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import MobileAdminDashboard from '@/components/admin/mobile-dashboard';
import DesktopAdminDashboard from '@/components/admin/desktop-dashboard';
import { useDoc, useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { doc } from 'firebase/firestore';
import MaintenancePage from '@/app/maintenance/page';
import LoadingSpinner from '@/components/loading-spinner';

export default function AdminDashboardPage() {
  const isMobile = useIsMobile();
  const firestore = useFirestore();
  const { user } = useUser();

  // Updated path to fetch maintenance settings from the new /system collection
  const settingsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/maintenance', 'main');
  }, [firestore]);

  const { data: settings, isLoading } = useDoc(settingsRef);

  // In a real app, this would use a more robust method like custom claims.
  // The useAdmin hook handles this logic now.
  const isAdmin = user?.email === 'admin@eatalyft.cm';

  if (isLoading) {
    return <LoadingSpinner />;
  }

  // Allow admins to bypass maintenance mode
  if (settings?.enabled && !isAdmin) {
    return <MaintenancePage />;
  }

  // Avoid rendering mismatch during server-side rendering
  if (isMobile === undefined) {
    return null; 
  }

  return isMobile ? <MobileAdminDashboard /> : <DesktopAdminDashboard />;
}
