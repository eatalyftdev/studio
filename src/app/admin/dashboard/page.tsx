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
        <div className="flex h-[calc(100vh-80px)] items-center justify-center p-4">
            <div className="text-center space-y-4">
                <div className="size-16 bg-destructive/10 rounded-full flex items-center justify-center mx-auto text-destructive">
                    <span className="material-symbols-outlined text-3xl">shield_person</span>
                </div>
                <h2 className="text-2xl font-bold">Unauthorized Access</h2>
                <p className="text-muted-foreground max-w-xs">You do not have permission to view the Eatalyft administration deck.</p>
            </div>
        </div>
    );
  }

  return <DesktopAdminDashboard />;
}
