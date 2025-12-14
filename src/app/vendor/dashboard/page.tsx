
'use client';

import React from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import MobileVendorDashboard from '@/components/vendor/mobile-dashboard';
import DesktopVendorDashboard from '@/components/vendor/desktop-dashboard';

export default function VendorDashboardPage() {
  const isMobile = useIsMobile();

  if (isMobile === undefined) {
    // Avoid rendering mismatch during server-side rendering
    return null;
  }

  return isMobile ? <MobileVendorDashboard /> : <DesktopVendorDashboard />;
}
