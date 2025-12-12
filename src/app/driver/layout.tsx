'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Map, Wallet, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { href: '/driver/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/driver/map', label: 'Map', icon: Map },
  { href: '/driver/wallet', label: 'Wallet', icon: Wallet },
  { href: '/driver/settings', label: 'Settings', icon: Settings },
];

export default function DriverLayout({
  children,
}: {
  children: React.ReactNode;
}) {
    const pathname = usePathname();
    const showNav = navItems.some(item => item.href === pathname);

  return (
    <div>
      <main>{children}</main>
      {showNav && (
        <div className="fixed bottom-0 w-full bg-background/95 backdrop-blur-lg border-t border-surface-highlight/30 z-50">
            <div className="flex justify-around items-center h-[70px] px-2 max-w-md mx-auto">
            {navItems.map((item) => {
                const isActive = item.href === pathname;
                return (
                <Link key={item.label} href={item.href} className={cn("flex flex-col items-center justify-center gap-1 w-full h-full transition-colors", isActive ? "text-primary" : "text-white/40 hover:text-white")}>
                    <item.icon className={cn(isActive && 'fill-primary')} />
                    <span className="text-[10px] font-bold">{item.label}</span>
                </Link>
                );
            })}
            </div>
        </div>
      )}
    </div>
  );
}
