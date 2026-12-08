'use client';

/**
 * Customer mobile navigation.
 * - Below 768px: premium FloatingDock (notch + bubble, pack icons).
 * - 768–1023px: legacy pill (tablet rail lands in a follow-up).
 * Five IA destinations everywhere: Home, Services, Wallet, Activity, Profile.
 */
import { usePathname } from 'next/navigation';
import { Bus, Package } from 'lucide-react';
import { BottomPillNav, bottomPillMatch } from '@/components/nav';
import { FloatingDock } from '@/components/dock/FloatingDock';
import {
  DockActivity,
  DockActivityActive,
  DockBoxo,
  DockBoxoActive,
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
    key: 'boxo',
    label: 'Boxo',
    href: '/user/boxo',
    icon: <DockBoxo />,
    iconActive: <DockBoxoActive />,
    match: (p: string) => bottomPillMatch(p, '/user/boxo'),
  },
  {
    key: 'services',
    label: 'Services',
    href: '/user/services',
    icon: <DockServices />,
    iconActive: <DockServicesActive />,
    match: (p: string) => bottomPillMatch(p, '/user/services'),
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

// Tablet pill keeps the legacy quick routes until the icon rail lands.
const TABLET_ITEMS = [
  { href: '/user/dashboard', label: 'Home', Icon: DockHome, match: (p: string) => bottomPillMatch(p, '/user/dashboard') },
  { href: '/bus', label: 'Travel', Icon: Bus, match: (p: string) => bottomPillMatch(p, '/bus') || bottomPillMatch(p, '/travel') },
  { href: '/parcel', label: 'Parcel', Icon: Package, match: (p: string) => bottomPillMatch(p, '/parcel') },
  {
    href: '/profile/wallet', label: 'Wallet', Icon: DockWallet,
    match: (p: string) => bottomPillMatch(p, '/profile/wallet') || bottomPillMatch(p, '/wallet'),
  },
  {
    href: '/profile', label: 'Profile', Icon: DockProfile,
    match: (p: string) => (bottomPillMatch(p, '/profile') || p === '/profile') && !bottomPillMatch(p, '/profile/wallet'),
  },
];

export function dockActiveKey(pathname: string): string {
  return DOCK_ITEMS.find((i) => i.match(pathname))?.key ?? 'home';
}

export default function BottomNav() {
  const pathname = usePathname();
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
