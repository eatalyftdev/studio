'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Map, Wallet, Settings, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

const navItems = [
  { href: '/driver/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/driver/map', label: 'Map', icon: Map },
  { href: '#', label: 'Add', icon: Plus, isCentral: true },
  { href: '/driver/wallet', label: 'Wallet', icon: Wallet },
  { href: '/driver/settings', label: 'Settings', icon: Settings },
];

export default function DriverLayout({
  children,
}: {
  children: React.ReactNode;
}) {
    const pathname = usePathname();

  return (
    <div>
      <main>{children}</main>
      <div className="fixed bottom-0 w-full bg-background-dark/95 backdrop-blur-lg border-t border-surface-highlight/30 z-50">
        <div className="flex justify-around items-center h-[70px] px-2 max-w-md mx-auto">
          {navItems.map((item) => {
            const isActive = item.href === pathname;

            if (item.isCentral) {
                return (
                    <div key={item.label} className="relative -top-5">
                        <Button size="icon" className="size-14 rounded-full bg-primary shadow-[0_4px_14px_rgba(242,13,13,0.5)] border-4 border-background-dark">
                            <item.icon className="text-white h-7 w-7" />
                        </Button>
                    </div>
                );
            }

            return (
              <Link key={item.label} href={item.href} className={cn("flex flex-col items-center justify-center gap-1 w-full h-full transition", isActive ? "text-primary" : "text-white/40 hover:text-white")}>
                <item.icon className={cn(isActive && 'fill-primary')} />
                <span className="text-[10px] font-bold">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
