'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Bus, Package, Wallet, User } from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/user/dashboard', label: 'Home', Icon: Home, match: ['/user/dashboard'] },
  { href: '/bus', label: 'Travel', Icon: Bus, match: ['/bus', '/travel'] },
  { href: '/parcel', label: 'Parcel', Icon: Package, match: ['/parcel'] },
  { href: '/profile/wallet', label: 'Wallet', Icon: Wallet, match: ['/profile/wallet', '/wallet'] },
  { href: '/profile', label: 'Profile', Icon: User, match: ['/profile'] },
] as const;

export default function BottomNav() {
  const pathname = usePathname();

  const isActive = (item: typeof NAV_ITEMS[number]) => {
    if (item.label === 'Profile') {
      return pathname === '/profile' || (pathname.startsWith('/profile') && !pathname.startsWith('/profile/wallet'));
    }
    return item.match.some((match) => pathname === match || pathname.startsWith(`${match}/`));
  };

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-2 lg:hidden"
    >
      <div className="mx-auto flex max-w-md items-center justify-between gap-1 rounded-[1.75rem] border border-border/60 bg-background/90 p-2 shadow-[0_18px_45px_-20px_hsl(var(--foreground)/0.5)] backdrop-blur-2xl supports-[backdrop-filter]:bg-background/75">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item);
          const { Icon } = item;
          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-[9px] font-black uppercase tracking-[0.08em] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:scale-95',
                active ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/25' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
              )}
            >
              <Icon size={18} strokeWidth={active ? 2.5 : 1.9} aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
