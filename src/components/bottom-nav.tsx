'use client';

/**
 * EataLyft Horizon — Mobile Bottom Navigation.
 * iOS safe-area aware. Matches the new design: Home / Rides / Eatz / Wallet / Profile.
 * Floating glass-card style with active indicator.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Car, Utensils, Wallet, User } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { href: '/dashboard',      label: 'Home',   icon: Home,     match: ['/dashboard'] },
  { href: '/ride',           label: 'Rides',  icon: Car,      match: ['/ride', '/rides'] },
  { href: '/food',           label: 'Eatz',   icon: Utensils, match: ['/food'] },
  { href: '/profile/wallet', label: 'Wallet', icon: Wallet,   match: ['/profile/wallet', '/wallet'] },
  { href: '/profile',        label: 'Profile', icon: User,    match: ['/profile'] },
];

export default function BottomNav() {
  const pathname = usePathname();

  const isItemActive = (item: typeof navItems[number]) => {
    if (item.label === 'Profile') return pathname === '/profile' || (pathname.startsWith('/profile') && !pathname.startsWith('/profile/wallet'));
    return item.match.some(m => pathname === m || pathname.startsWith(m + '/'));
  };

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 flex justify-center pointer-events-none"
      style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
    >
      <div className="bg-background/95 backdrop-blur-2xl border border-border/50 rounded-[2rem] shadow-2xl shadow-black/10 mx-3 mb-2 px-2 py-2 flex items-center justify-around w-full max-w-md pointer-events-auto">
        {navItems.map((item) => {
          const isActive = isItemActive(item);
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                'flex-1 flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-2xl transition-all duration-300 active:scale-95',
                isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon
                size={22}
                strokeWidth={isActive ? 2.5 : 2}
                className={cn('transition-transform duration-300', isActive && 'scale-110')}
              />
              <span
                className={cn(
                  'text-[10px] font-black tracking-tight leading-none transition-all',
                  isActive ? 'opacity-100' : 'opacity-70'
                )}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
