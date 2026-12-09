'use client';

import React from 'react';
import DesktopAdminDashboard from '@/components/admin/desktop-dashboard';
import LoadingSpinner from '@/components/loading-spinner';
import { useAuthV2 } from '@/hooks/use-auth-v2';
import { V2AuthBadge } from '@/components/auth/v2-auth-badge';
import { useRequireRole } from '@/hooks/use-require-role';
import FinancialOverview from '@/components/admin/financial-overview';

export default function AdminDashboardPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin']);
  const authV2 = useAuthV2();

  if (isChecking) return <LoadingSpinner />;

  return (
    <div className="relative">
      {authV2.isV2Auth && (
        <div className="absolute top-4 right-4 z-50">
          <V2AuthBadge authV2={authV2} />
        </div>
      )}
      <DesktopAdminDashboard />
      <div className="px-4 pb-8 lg:px-6"><FinancialOverview /></div>
    </div>
  );
}
