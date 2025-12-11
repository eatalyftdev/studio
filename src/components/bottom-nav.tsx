'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Compass, User, Tag } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { href: '/dashboard', label: 'Home', icon: Home },
  { href: '/services', label: 'Services', icon: Compass },
  { href: '/dashboard', label: 'Offers', icon: Tag },
  { href: '/profile', label: 'Profile', icon: User },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background/80 backdrop-blur-sm">
      <nav className="container mx-auto flex h-16 max-w-md items-center justify-around">
        {navItems.map((item) => {
          // A more specific check for the 'Offers' tab to avoid it being active on the dashboard
          const isDashboard = item.href === '/dashboard' && pathname === '/dashboard';
          const isOffersTabAndDashboard = item.label === 'Offers' && pathname === '/dashboard';
          const isOtherTab = item.href !== '/dashboard' && pathname.startsWith(item.href);
          
          let isActive = false;
          if (item.label === 'Home') {
            isActive = isDashboard;
          } else if (item.label === 'Offers') {
            // This logic will need to be updated when the offers page is created.
            // For now, it won't be active unless we create an /offers page.
            isActive = pathname === '/offers';
          }
          else {
            isActive = isOtherTab;
          }

          return (
            <Link
              key={item.label} // Using label as key since href is duplicated now
              href={item.href}
              className={cn(
                'flex flex-col items-center gap-1 p-2 text-muted-foreground transition-colors hover:text-primary',
                isActive && 'text-primary'
              )}
            >
              <item.icon className="h-6 w-6" />
              <span className="text-xs font-medium">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
