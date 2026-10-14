'use client';

import { Package } from 'lucide-react';
import { BottomPillNav, bottomPillMatch } from '@/components/nav';
import { IconBusTicket, IconHome, IconProfile, IconWallet } from '@/components/icons/superapp-icons';

const NAV_ITEMS = [
  {
    href: '/user/dashboard',
    label: 'Home',
    Icon: IconHome,
    match: (p: string) => bottomPillMatch(p, '/user/dashboard'),
  },
  {
    href: '/bus',
    label: 'Travel',
    Icon: IconBusTicket,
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
    Icon: IconWallet,
    match: (p: string) =>
      bottomPillMatch(p, '/profile/wallet') || bottomPillMatch(p, '/wallet'),
  },
  {
    href: '/profile',
    label: 'Profile',
    Icon: IconProfile,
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