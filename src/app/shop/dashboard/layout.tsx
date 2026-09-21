'use client';

/**
 * Shop dashboard layout — role gate + logout preserved verbatim,
 * chrome unified on PanelShell (replaces the bespoke sidebar + topbar).
 */
import React from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { useRequireRole } from '@/hooks/use-require-role';
import { useUser, useAuth } from '@/firebase';
import { PanelShell } from '@/components/shell/PanelShell';
import { shopPanel } from '@/components/shell/panel-config';

export default function ShopDashboardLayout({ children }: { children: React.ReactNode }) {
  useRequireRole(['shop']);

  const router = useRouter();
  const { user } = useUser();
  const auth = useAuth();

  const handleLogout = async () => {
    if (auth) {
      await auth.signOut();
    } else {
      await signOut(firebaseAuth);
    }
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/shop/login');
  };

  const name = user?.displayName || user?.email || 'Esse Shop';

  return (
    <PanelShell
      config={shopPanel}
      profile={{
        name,
        role: 'Merchant',
        avatarUrl: user?.photoURL || undefined,
        links: [
          { href: '/shop/dashboard/profile', label: 'Profile' },
          { href: '/shop/dashboard/preferences', label: 'Preferences' },
        ],
        onLogout: () => { handleLogout().catch(() => {}); },
      }}
      sidebarProfile={{
        name,
        role: 'Merchant',
        avatarUrl: user?.photoURL || undefined,
        onLogout: () => { handleLogout().catch(() => {}); },
      }}
      showCurrency
    >
      {children}
    </PanelShell>
  );
}
