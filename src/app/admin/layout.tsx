'use client';

/**
 * Admin layout — PanelShell migration (Phase 3).
 *
 * Same guards and behavior as before (AdminAuthGuard, public auth pages,
 * permission-filtered nav, activity notifications, logout), now rendered
 * through the shared PanelShell + regrouped `adminPanel` config. No RBAC,
 * auth, or payment logic changed — only the chrome.
 */
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n';
import { usePathname, useRouter } from 'next/navigation';
import { Car, Loader2, Package, Receipt, UserPlus, Utensils, Wallet } from 'lucide-react';
import { useAuth } from '@/firebase';
import { useAdmin } from '@/hooks/use-admin';
import { useAdminActivities, type ActivityItem } from '@/hooks/use-admin-activities';
import { performLogout } from '@/lib/logout';
import { devAuthLog } from '@/lib/auth/role-canonical';
import { PendingSetupBanner } from '@/components/auth/PendingSetupBanner';
import { BorderAvatar } from '@/components/shadcn-space/avatar/avatar-04';
import type { UserRole } from '@/services/auth.service';
import { PanelShell } from '@/components/shell/PanelShell';
import type { NotificationItem } from '@/components/shell/PanelTopbar';
import { adminPanel } from '@/components/shell/panel-config';
import { MotionButton } from '@/components/ui/motion-button';

function activityIcon(type: ActivityItem['type']) {
  switch (type) {
    case 'signup': return UserPlus;
    case 'ride': return Car;
    case 'parcel': return Package;
    case 'food': return Utensils;
    case 'transaction': return Wallet;
    default: return Receipt;
  }
}







const AdminAuthGuard = ({ children }: { children: React.ReactNode }) => {
  const { isAdmin, isLoading, sessionState, role, adminProfile } = useAdmin();
  const router = useRouter();
  const pathname = usePathname();

  // One guard order, one redirect rule (mirrors src/lib/auth/panel-access.ts):
  //   still checking             → spinner (no premature redirect)
  //   error (transient)          → render — middleware already enforced server-side
  //   no session                 → this panel's login (/admin/login?next=…)
  //   session + wrong role       → /unauthorized (403) — NEVER the user login
  useEffect(() => {
    if (isLoading || sessionState === 'unknown') return;

    if (sessionState === 'no-session') {
      devAuthLog('adminLayout.decision', { path: pathname, decision: 'login' });
      router.push(`/admin/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    if (sessionState === 'not-admin') {
      devAuthLog('adminLayout.decision', { path: pathname, decision: 'forbidden' });
      router.replace('/unauthorized');
    }
  }, [isLoading, sessionState, pathname, router]);

  if (isLoading || sessionState === 'unknown' || sessionState === 'no-session' || sessionState === 'not-admin') {
    return (
      <div className="flex min-h-screen flex-1 items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="size-8 animate-spin text-primary" aria-hidden="true" />
          <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Verifying Access</p>
        </div>
      </div>
    );
  }

  // isAdmin (or transient error with cached admin state) — render the shell.
  const profileStatus: string = (adminProfile as { status?: string } | null)?.status ?? 'active';

  return (
    <>
      <PendingSetupBanner role={role as UserRole} status={profileStatus} />
      {children}
    </>
  );
};

function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, adminProfile, hasPermission, isSuperAdmin } = useAdmin();
  const { t } = useTranslation();
  const auth = useAuth();
  const { activities } = useAdminActivities(10);
  const [lastRead, setLastRead] = useState(0);

  useEffect(() => {
    try {
      setLastRead(Number(localStorage.getItem('admin_last_read_activity') || '0'));
    } catch { /* storage unavailable */ }
  }, []);

  const markRead = () => {
    try {
      localStorage.setItem('admin_last_read_activity', String(Date.now()));
    } catch { /* ignore */ }
    setLastRead(Date.now());
  };

  const notifications = useMemo(() => {
    const items: NotificationItem[] = activities.slice(0, 6).map((a) => ({
      id: a.id,
      title: a.title,
      subtitle: a.subtitle,
      time: a.timestamp.toLocaleString(),
      unread: a.timestamp.getTime() > lastRead,
      icon: activityIcon(a.type),
    }));
    return {
      items,
      unread: items.filter((i) => i.unread).length,
      viewAllHref: '/admin/notifications',
    };
  }, [activities, lastRead]);

  const roleLabel = adminProfile?.isSuperAdmin
    ? 'Super Admin'
    : adminProfile?.role
      ? adminProfile.role.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : 'Admin';

  const can = React.useCallback((permission?: string) => {
    if (!permission) return true;
    // Vault nav: super_admin by default, even without the explicit grant.
    if (permission === 'integrations:manage' && isSuperAdmin) return true;
    return hasPermission(permission);
  }, [hasPermission, isSuperAdmin]);

  return (
    <PanelShell
      config={adminPanel}
      can={can}
      notifications={notifications}
      showCurrency={false}
      profile={{
        name: user?.displayName || 'Admin',
        role: roleLabel,
        avatarUrl: user?.photoURL || undefined,
        links: [
          { href: '/admin/profile', label: 'Profile Settings' },
          { href: '/admin/settings/system', label: 'System Config' },
        ],
        onLogout: () => {
          if (auth) performLogout(auth, '/admin/login');
        },
      }}
      sidebarProfile={{
        name: user?.displayName || 'Admin',
        role: roleLabel,
        avatarUrl: user?.photoURL || undefined,
        onLogout: () => {
          if (auth) performLogout(auth, '/admin/login');
        },
      }}
      footerCard={
        <div className="mb-2 rounded-xl bg-sidebar-accent p-4">
          <p className="mb-1 text-xs font-bold text-sidebar-accent-foreground">Eatalyft Horizon</p>
          <p className="mb-3 text-[10px] text-sidebar-foreground/60">Core Administration Terminal</p>
          <Link href="/admin/management/tickets">
            <MotionButton size="sm" variant="secondary" className="h-8 w-full border-none bg-primary text-[10px] font-bold text-white hover:bg-primary/90">
              {t('admin_support')}
            </MotionButton>
          </Link>
        </div>
      }
      paletteActions={[
        {
          id: 'mark-read',
          label: 'Mark notifications as read',
          group: 'Actions',
          onSelect: markRead,
        },
      ]}
    >
      {children}
    </PanelShell>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const publicAdminPages = ['/admin/login', '/admin/setup', '/admin/signup'];
  if (publicAdminPages.includes(pathname)) {
    return (
      <div style={{ minHeight: '100vh', background: '#0A0E1A' }}>
        {children}
      </div>
    );
  }

  return (
    <AdminAuthGuard>
      <AdminShell>{children}</AdminShell>
    </AdminAuthGuard>
  );
}
