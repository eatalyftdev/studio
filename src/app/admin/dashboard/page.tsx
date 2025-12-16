'use client';

import React from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import MobileAdminDashboard from '@/components/admin/mobile-dashboard';
import DesktopAdminDashboard from '@/components/admin/desktop-dashboard';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import MaintenancePage from '@/app/maintenance/page';

export default function AdminDashboardPage() {
  const isMobile = useIsMobile();
  const firestore = useFirestore();

  const settingsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'settings', 'global');
  }, [firestore]);

  const { data: settings, isLoading } = useDoc(settingsRef);

  if (isLoading) {
    return null; // Or a loading spinner
  }

  if (settings?.maintenanceMode) {
    return <MaintenancePage />;
  }

  // Avoid rendering mismatch during server-side rendering
  if (isMobile === undefined) {
    return null; 
  }

  return isMobile ? <MobileAdminDashboard /> : <DesktopAdminDashboard />;
}
