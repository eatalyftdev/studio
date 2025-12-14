'use client';

import React from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import MobileAdminDashboard from '@/components/admin/mobile-dashboard';
import DesktopAdminDashboard from '@/components/admin/desktop-dashboard';

export default function AdminDashboardPage() {
  const isMobile = useIsMobile();

  // Avoid rendering mismatch during server-side rendering
  if (isMobile === undefined) {
    return null; 
  }

  return isMobile ? <MobileAdminDashboard /> : <DesktopAdminDashboard />;
}
