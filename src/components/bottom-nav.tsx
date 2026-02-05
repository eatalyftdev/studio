'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, User, Wallet, Compass as CompassIcon, QrCode } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { href: '/dashboard', label: 'Hub', icon: Home },
  { href: '/services', label: 'Ecosystem', icon: CompassIcon },
  { href: '/scan', label: 'Scan', icon: QrCode, isCentral: true },
  { href: '/profile/wallet', label: 'EataPay', icon: Wallet },
  { href: '/profile', label: 'Identity', icon: User },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-6 left-6 right-6 z-50">
        <div className="bg-background/80 backdrop-blur-2xl border border-white/10 rounded-[2rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20">
        {navItems.map((item) => {
          const isActive = !item.isCentral && pathname.startsWith(item.href);

          if (item.isCentral) {
            return (
                <Link key={item.label} href={item.href} className="relative -top-10 group">
                    <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl group-hover:bg-primary/60 transition-all duration-500"></div>
                    <div className="relative bg-primary text-white rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl shadow-primary/40 group-hover:scale-110 active:scale-90 transition-all border-4 border-background">
                        <item.icon className="size-8" />
                    </div>
                </Link>
            )
          }

          return (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                'flex-1 flex flex-col items-center justify-center gap-1.5 h-full transition-all duration-300',
                isActive ? 'text-primary scale-110' : 'text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100'
              )}
            >
              <div className={cn(
                  "p-2 rounded-xl transition-colors",
                  isActive ? "bg-primary/10" : "bg-transparent"
              )}>
                <item.icon className={cn("size-5", isActive && "stroke-[2.5px]")} />
              </div>
              <span className={cn(
                  "text-[8px] font-black uppercase tracking-[0.2em]",
                  isActive ? "text-primary" : "text-muted-foreground"
              )}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
