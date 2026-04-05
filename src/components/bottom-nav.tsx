
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, User, Wallet, Compass as CompassIcon, QrCode } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { href: '/dashboard', label: 'Hub', icon: Home },
  { href: '/services', label: 'Nodes', icon: CompassIcon },
  { href: '/scan', label: 'ID', icon: QrCode, isCentral: true },
  { href: '/profile/wallet', label: 'EataPay', icon: Wallet },
  { href: '/profile', label: 'Identity', icon: User },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 px-4 sm:px-6 pb-safe-or-6 flex justify-center pointer-events-none" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
        <div className="bg-background/80 backdrop-blur-2xl border border-white/10 rounded-[2.5rem] shadow-2xl shadow-black/50 p-2.5 flex items-center justify-around h-20 w-full max-w-md pointer-events-auto transition-all duration-700 group/nav">
        
        {/* Dynamic Nav Accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-[1px] bg-gradient-to-r from-transparent via-primary to-transparent opacity-20 group-hover/nav:opacity-100 transition-opacity duration-700"></div>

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
                'flex-1 flex flex-col items-center justify-center gap-1.5 h-full transition-all duration-500',
                isActive ? 'text-primary scale-110' : 'text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100'
              )}
            >
              <div className={cn(
                  "p-2.5 rounded-2xl transition-all duration-500",
                  isActive ? "bg-primary/10 shadow-inner" : "bg-transparent"
              )}>
                <item.icon className={cn("size-5 transition-transform duration-500", isActive && "stroke-[2.5px] scale-110")} />
              </div>
              <span className={cn(
                  "text-[8px] font-black uppercase tracking-[0.2em] transition-all duration-500",
                  isActive ? "text-primary opacity-100" : "text-muted-foreground"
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
