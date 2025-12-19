'use client';

import React from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import MobileAdminDashboard from '@/components/admin/mobile-dashboard';
import DesktopAdminDashboard from '@/components/admin/desktop-dashboard';
import { useAdmin } from '@/hooks/use-admin';
import LoadingSpinner from '@/components/loading-spinner';

export default function AdminDashboardPage() {
  const isMobile = useIsMobile();
  const { isAdmin, isLoading } = useAdmin();

  // Data fetching is disabled to allow for UI and database schema development.
  const settings = { enabled: false };

  if (isLoading) {
    return <LoadingSpinner />;
  }

  // Allow admins to bypass maintenance mode (logic is kept, but data is static)
  if (settings?.enabled && !isAdmin) {
    // This page won't be shown as settings.enabled is false, but the logic remains.
    return <div>Maintenance Mode</div>;
  }

  // Avoid rendering mismatch during server-side rendering
  if (isMobile === undefined) {
    return null; 
  }

  return isMobile ? <MobileAdminDashboard /> : <DesktopAdminDashboard />;
}
