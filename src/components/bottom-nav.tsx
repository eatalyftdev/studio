'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Compass, User, Tag, History, Wallet, PersonStanding, Scan, Compass as CompassIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { QrCode } from 'lucide-react';

const navItems = [
  { href: '/dashboard', label: 'Home', icon: Home },
  { href: '/services', label: 'Services', icon: CompassIcon },
  { href: '/scan', label: 'Scan', icon: QrCode, isCentral: true },
  { href: '/profile/wallet', label: 'Wallet', icon: Wallet },
  { href: '/profile', label: 'Account', icon: User },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-4 left-4 right-4 z-50">
        <div className="bg-card/90 backdrop-blur-xl border border-white/5 rounded-2xl shadow-2xl shadow-black/50 p-1 flex items-center justify-around h-16">
        {navItems.map((item) => {
          const isActive = !item.isCentral && pathname.startsWith(item.href);

          if (item.isCentral) {
            return (
                <Link key={item.label} href={item.href} className="relative -top-6 bg-primary text-white rounded-full size-14 flex items-center justify-center shadow-lg shadow-primary/40 hover:scale-105 active:scale-95 transition-all border-4 border-background">
                    <item.icon className="h-7 w-7" />
                </Link>
            )
          }

          return (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                'flex-1 flex flex-col items-center justify-center gap-1 h-full text-muted-foreground hover:text-white transition-colors',
                isActive && 'text-primary'
              )}
            >
              <item.icon className="h-6 w-6" />
              <span className="text-[10px] font-bold">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
