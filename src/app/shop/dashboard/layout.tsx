'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, ShoppingCart, Package, FolderOpen, Upload,
  Wallet, User, Settings, LifeBuoy, LogOut, Store, ChevronRight,
  Menu, X, Sun, Moon, Bell
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser } from '@/firebase';
import { signOut } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { useRequireRole } from '@/hooks/use-require-role';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';

const NAV_ITEMS = [
  { href: '/shop/dashboard',             label: 'Dashboard',   icon: LayoutDashboard, exact: true },
  { href: '/shop/dashboard/orders',      label: 'Orders',      icon: ShoppingCart },
  { href: '/shop/dashboard/products',    label: 'Products',    icon: Package },
  { href: '/shop/dashboard/categories',  label: 'Categories',  icon: FolderOpen },
  { href: '/shop/dashboard/upload',      label: 'Upload Media',icon: Upload },
  { href: '/shop/dashboard/wallet',      label: 'Wallet',      icon: Wallet },
  { href: '/shop/dashboard/profile',     label: 'Profile',     icon: User },
  { href: '/shop/dashboard/preferences', label: 'Preferences', icon: Settings },
  { href: '/shop/dashboard/support',     label: 'Support',     icon: LifeBuoy },
];

export default function ShopDashboardLayout({ children }: { children: React.ReactNode }) {
  useRequireRole(['shop']);

  const pathname = usePathname();
  const router = useRouter();
  const { user } = useUser();
  const { theme, setTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await signOut(firebaseAuth);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/shop/login');
  };

  const isActive = (item: typeof NAV_ITEMS[number]) => {
    if (item.exact) return pathname === item.href;
    return pathname.startsWith(item.href);
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-6 border-b border-border/30">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-2xl bg-primary flex items-center justify-center shadow-lg shadow-primary/30">
            <Store size={20} className="text-white" />
          </div>
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-primary">Esse Shop</p>
            <p className="text-[10px] text-muted-foreground font-bold truncate max-w-[140px]">{user?.email || 'Shop Portal'}</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto no-scrollbar">
        {NAV_ITEMS.map(item => {
          const active = isActive(item);
          const { icon: Icon } = item;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setSidebarOpen(false)}
              className={cn(
                'flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all duration-200 group',
                active
                  ? 'bg-primary text-white shadow-lg shadow-primary/25'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
              )}
            >
              <Icon size={17} className={cn('flex-shrink-0', active ? 'text-white' : '')} />
              <span className="flex-1">{item.label}</span>
              {active && <ChevronRight size={14} className="opacity-70" />}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-border/30 space-y-2">
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold text-muted-foreground hover:bg-secondary hover:text-foreground transition-all"
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
        </button>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold text-destructive hover:bg-destructive/10 transition-all"
        >
          <LogOut size={17} />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-64 border-r border-border/30 bg-card/50 backdrop-blur-sm fixed h-full z-30">
        <SidebarContent />
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-72 bg-card shadow-2xl z-50">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 lg:ml-64 flex flex-col min-h-screen">
        {/* Top bar */}
        <header className="sticky top-0 z-20 h-16 bg-card/80 backdrop-blur-xl border-b border-border/30 flex items-center justify-between px-5 lg:px-8" style={{ paddingTop: 'env(safe-area-inset-top, 0)' }}>
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden size-10 rounded-2xl bg-secondary flex items-center justify-center"
          >
            <Menu size={18} />
          </button>
          <div className="hidden lg:flex items-center gap-2">
            <div className="size-7 rounded-lg bg-primary/10 flex items-center justify-center">
              <Store size={14} className="text-primary" />
            </div>
            <span className="text-sm font-black uppercase tracking-widest text-primary">Esse Shop</span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="size-9 rounded-2xl">
              <Bell size={16} />
            </Button>
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="size-9 rounded-2xl bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-colors"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-5 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
