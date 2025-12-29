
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

  if (isLoading) {
    return <LoadingSpinner />;
  }

  // A simple guard to ensure only admins can see this page.
  // The main layout guard also handles redirection.
  if (!isAdmin) {
    return (
        <div className="flex h-screen items-center justify-center">
            <p>You do not have permission to view this page.</p>
        </div>
    );
  }

  // Avoid rendering mismatch during server-side rendering
  if (isMobile === undefined) {
    return <LoadingSpinner />; 
  }

  return isMobile ? <MobileAdminDashboard /> : <DesktopAdminDashboard />;
}
