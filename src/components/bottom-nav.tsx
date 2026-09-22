'use client';

import { Home, Bus, Package, Wallet, User } from 'lucide-react';
import { BottomPillNav, bottomPillMatch } from '@/components/nav';

const NAV_ITEMS = [
  {
    href: '/user/dashboard',
    label: 'Home',
    Icon: Home,
    match: (p: string) => bottomPillMatch(p, '/user/dashboard'),
  },
  {
    href: '/bus',
    label: 'Travel',
    Icon: Bus,
    match: (p: string) =>
      bottomPillMatch(p, '/bus') || bottomPillMatch(p, '/travel'),
  },
  {
    href: '/parcel',
    label: 'Parcel',
    Icon: Package,
    match: (p: string) => bottomPillMatch(p, '/parcel'),
  },
  {
    href: '/profile/wallet',
    label: 'Wallet',
    Icon: Wallet,
    match: (p: string) =>
      bottomPillMatch(p, '/profile/wallet') || bottomPillMatch(p, '/wallet'),
  },
  {
    href: '/profile',
    label: 'Profile',
    Icon: User,
    match: (p: string) =>
      (bottomPillMatch(p, '/profile') || p === '/profile') &&
      !bottomPillMatch(p, '/profile/wallet'),
  },
];

export default function BottomNav() {
  return (
    <BottomPillNav
      items={NAV_ITEMS}
      ariaLabel="Mobile navigation"
      hideBreakpoint="lg"
    />
  );
}