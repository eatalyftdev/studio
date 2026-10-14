'use client';

import Link from 'next/link';
import { Bell, ChevronDown, Search, Wallet as WalletIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { cn } from '@/lib/utils';

type DesktopHeaderProps = { walletBalance: number };

const links = [
  { href: '/user/dashboard', label: 'Overview' },
  { href: '/profile/history', label: 'Activity' },
  { href: '/services', label: 'Services' },
  { href: '/payments', label: 'EataPay' },
];

export function DesktopHeader({ walletBalance }: DesktopHeaderProps) {
  const router = useRouter();
  const { user } = useUser();
  const { activities } = useUserNotifications(user?.uid);
  const [searchValue, setSearchValue] = useState('');

  const unreadCount = useMemo(() => activities.length, [activities]);
  const formattedBalance = walletBalance >= 1000 ? `${(walletBalance / 1000).toFixed(1)}K` : walletBalance.toFixed(0);
  const initials = (user?.displayName || user?.email || 'U')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const query = searchValue.trim();
    router.push(query ? `/services?search=${encodeURIComponent(query)}` : '/services');
  };

  return (
    <header className="hidden border-b border-border/50 bg-background/85 backdrop-blur-2xl lg:block">
      <div className="mx-auto flex max-w-7xl items-center gap-5 px-8 py-4 xl:px-10">
        <Link href="/user/dashboard" className="shrink-0 text-xl font-black tracking-[-0.08em]" aria-label="EataLyft dashboard">
          EATA<span className="text-primary">LYFT</span>
        </Link>

        <nav aria-label="Dashboard navigation" className="flex items-center gap-1 rounded-full border border-border/60 bg-secondary/55 p-1">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className={cn('rounded-full px-4 py-2 text-xs font-bold text-muted-foreground transition-colors hover:bg-background hover:text-foreground', link.href === '/user/dashboard' && 'bg-background text-foreground shadow-sm')}>
              {link.label}
            </Link>
          ))}
        </nav>

        <form onSubmit={submitSearch} className="ml-auto flex h-11 min-w-56 max-w-sm flex-1 items-center gap-2 rounded-full border border-border/60 bg-card px-4 focus-within:border-primary/50">
          <Search className="size-4 text-muted-foreground" aria-hidden="true" />
          <input value={searchValue} onChange={(event) => setSearchValue(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/60" placeholder="Search services" aria-label="Search services" />
        </form>

        <Link href="/profile/wallet" className="flex h-11 items-center gap-2 rounded-full bg-foreground px-4 text-background transition-opacity hover:opacity-90">
          <WalletIcon className="size-4" aria-hidden="true" />
          <span className="text-xs font-black tracking-wide">XAF {formattedBalance}</span>
        </Link>
        <Link href="/user/notifications" className="relative flex size-11 items-center justify-center rounded-full border border-border/60 bg-card hover:border-primary/40" aria-label="Notifications">
          <Bell className="size-4" aria-hidden="true" />
          {unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-primary px-1.5 py-0.5 text-center text-[9px] font-black text-primary-foreground">{unreadCount > 9 ? '9+' : unreadCount}</span>}
        </Link>
        <Link href="/profile" className="flex items-center gap-2 rounded-full border border-border/60 bg-card py-1.5 pl-1.5 pr-3 hover:border-primary/40" aria-label="Open profile">
          <span className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-black text-primary-foreground">{initials}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}
