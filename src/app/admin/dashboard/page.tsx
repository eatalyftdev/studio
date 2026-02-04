
'use client';

import React from 'react';
import DesktopAdminDashboard from '@/components/admin/desktop-dashboard';
import { useAdmin } from '@/hooks/use-admin';
import LoadingSpinner from '@/components/loading-spinner';

export default function AdminDashboardPage() {
  const { isAdmin, isLoading } = useAdmin();

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (!isAdmin) {
    return (
        <div className="flex h-screen items-center justify-center">
            <p>You do not have permission to view this page.</p>
        </div>
    );
  }

  return <DesktopAdminDashboard />;
}
