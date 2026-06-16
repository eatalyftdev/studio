'use client';

/**
 * EataLyft — Mobile Bottom Navigation.
 * 5 items: Home · Travel · Parcel · Wallet · Profile
 * Matches the reference design — active item is red, others are gray.
 * iOS safe-area aware (env(safe-area-inset-bottom)).
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Bus, Package, Wallet, User } from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/user/dashboard', label: 'Home',    Icon: Home,    match: ['/user/dashboard'] },
  { href: '/bus',            label: 'Travel',  Icon: Bus,     match: ['/bus', '/travel']  },
  { href: '/parcel',         label: 'Parcel',  Icon: Package, match: ['/parcel']          },
  { href: '/profile/wallet', label: 'Wallet',  Icon: Wallet,  match: ['/profile/wallet', '/wallet'] },
  { href: '/profile',        label: 'Profile', Icon: User,    match: ['/profile']         },
] as const;

export default function BottomNav() {
  const pathname = usePathname();

  const isActive = (item: typeof NAV_ITEMS[number]) => {
    if (item.label === 'Profile')
      return pathname === '/profile' || (pathname.startsWith('/profile') && !pathname.startsWith('/profile/wallet'));
    return item.match.some(m => pathname === m || pathname.startsWith(m + '/'));
  };

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-100"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.5rem)' }}
    >
      <div className="flex items-stretch justify-around max-w-xl mx-auto">
        {NAV_ITEMS.map(item => {
          const active = isActive(item);
          const { Icon } = item;
          return (
            <Link
              key={item.label}
              href={item.href}
              className="flex-1 flex flex-col items-center justify-center gap-1 py-2.5 active:opacity-70 transition-opacity"
            >
              <Icon
                size={22}
                strokeWidth={active ? 2.5 : 1.8}
                className={cn('transition-colors', active ? 'text-[#E31E24]' : 'text-gray-400')}
              />
              <span className={cn(
                'text-[9px] font-black tracking-tight transition-colors',
                active ? 'text-[#E31E24]' : 'text-gray-400',
              )}>
                {item.label}
              </span>
              {active && (
                <span className="absolute bottom-0 w-8 h-0.5 rounded-full bg-[#E31E24]" />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
