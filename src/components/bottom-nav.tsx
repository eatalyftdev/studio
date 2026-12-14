'use client';

import { usePathname } from 'next/navigation';
import { BottomPillNav, bottomPillMatch } from '@/components/nav';
import { FloatingDock } from '@/components/dock/FloatingDock';
import {
  DockActivity,
  DockActivityActive,
  DockHome,
  DockHomeActive,
  DockProfile,
  DockProfileActive,
  DockServices,
  DockServicesActive,
  DockWallet,
  DockWalletActive,
} from '@/components/dock/dock-icons';

export const DOCK_ITEMS = [
  {
    key: 'home',
    label: 'Home',
    href: '/user/dashboard',
    icon: <DockHome />,
    iconActive: <DockHomeActive />,
    match: (p: string) => bottomPillMatch(p, '/user/dashboard'),
  },
  {
    key: 'services',
    label: 'Services',
    href: '/user/services',
    icon: <DockServices />,
    iconActive: <DockServicesActive />,
    match: (p: string) => bottomPillMatch(p, '/user/services') || bottomPillMatch(p, '/user/boxo'),
  },
  {
    key: 'wallet',
    label: 'Wallet',
    href: '/profile/wallet',
    icon: <DockWallet />,
    iconActive: <DockWalletActive />,
    inactiveClassName: 'text-brand/70',
    match: (p: string) => bottomPillMatch(p, '/profile/wallet') || bottomPillMatch(p, '/wallet'),
  },
  {
    key: 'activity',
    label: 'Activity',
    href: '/user/activity',
    icon: <DockActivity />,
    iconActive: <DockActivityActive />,
    match: (p: string) => bottomPillMatch(p, '/user/activity') || bottomPillMatch(p, '/activity'),
  },
  {
    key: 'profile',
    label: 'Profile',
    href: '/profile',
    icon: <DockProfile />,
    iconActive: <DockProfileActive />,
    match: (p: string) =>
      (bottomPillMatch(p, '/profile') || p === '/profile') && !bottomPillMatch(p, '/profile/wallet'),
  },
];

const TABLET_ITEMS = [
  { href: '/user/dashboard', label: 'Home', Icon: DockHome, match: (p: string) => bottomPillMatch(p, '/user/dashboard') },
  { href: '/user/services', label: 'Services', Icon: DockServices, match: (p: string) => bottomPillMatch(p, '/user/services') },
  {
    href: '/profile/wallet',
    label: 'Wallet',
    Icon: DockWallet,
    match: (p: string) => bottomPillMatch(p, '/profile/wallet') || bottomPillMatch(p, '/wallet'),
  },
  { href: '/user/activity', label: 'Activity', Icon: DockActivity, match: (p: string) => bottomPillMatch(p, '/user/activity') },
  {
    href: '/profile',
    label: 'Profile',
    Icon: DockProfile,
    match: (p: string) => (bottomPillMatch(p, '/profile') || p === '/profile') && !bottomPillMatch(p, '/profile/wallet'),
  },
];

export function dockActiveKey(pathname: string): string {
  return DOCK_ITEMS.find((i) => i.match(pathname))?.key ?? 'home';
}

export default function BottomNav() {
  const pathname = usePathname() || '/user/dashboard';
  const activeKey = dockActiveKey(pathname);
  return (
    <>
      <div className="md:hidden">
        <FloatingDock
          items={DOCK_ITEMS.map(({ match, ...rest }) => rest)}
          activeKey={activeKey}
          ariaLabel="Mobile navigation"
        />
      </div>
      <div className="hidden md:block lg:hidden">
        <BottomPillNav items={TABLET_ITEMS} ariaLabel="Mobile navigation" hideBreakpoint="lg" />
      </div>
    </>
  );
}