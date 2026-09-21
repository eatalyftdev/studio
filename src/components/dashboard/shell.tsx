'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  Bus,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  EyeOff,
  Gamepad2,
  Gift,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  Plane,
  Search,
  Send,
  Settings,
  Sun,
  Wifi,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useAuth, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { performLogout } from '@/lib/logout';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useTheme } from 'next-themes';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CommandMenu } from '@/components/dashboard/command-menu';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: string[];
}

const MAIN_NAV: NavItem[] = [
  { label: 'shell_overview', href: '/user/dashboard', icon: LayoutDashboard },
  { label: 'shell_wallet', href: '/profile/wallet', icon: Send },
  { label: 'shell_payments', href: '/payments', icon: Send },
  { label: 'shell_buses', href: '/bus', icon: Bus },
  { label: 'shell_flights', href: '/travel', icon: Plane },
  { label: 'shell_giftcards', href: '/gift-cards', icon: Gift },
  { label: 'shell_esim', href: '/esim', icon: Wifi },
  { label: 'shell_games', href: '/games', icon: Gamepad2 },
  { label: 'shell_track', href: '/track', icon: Package },
];

const ACCOUNT_NAV: NavItem[] = [
  { label: 'shell_notifications', href: '/notifications', icon: Bell },
  { label: 'shell_settings', href: '/profile/settings', icon: Settings },
];

const MOBILE_TABS: NavItem[] = [
  { label: 'shell_tab_home', href: '/', icon: LayoutDashboard },
  { label: 'shell_tab_wallet', href: '/profile/wallet', icon: Send },
  { label: 'shell_tab_cards', href: '/gift-cards', icon: Gift },
  { label: 'shell_tab_esim', href: '/esim', icon: Wifi },
  { label: 'shell_tab_profile', href: '/profile/settings', icon: Settings },
];

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  agent: 'Agent',
  vendor: 'Vendor',
  driver: 'Driver',
  handyman: 'Handyman',
  nanny: 'Nanny',
  hotel_manager: 'Hotel',
  agency_manager: 'Agency',
  sub_agent: 'Station',
  creator: 'Creator',
  influencer: 'Creator',
  accountant: 'Ledger',
  dispatch: 'Dispatch',
};

const xaf = (n: number) => `${Math.round(n).toLocaleString('en-US')} XAF`;

function getInitials(name?: string | null) {
  return (name || 'U')
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();

  const [collapsed, setCollapsed] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [revealBalance, setRevealBalance] = React.useState(false);
  const [role, setRole] = React.useState<string | null>(null);
  const [dashboardUrl, setDashboardUrl] = React.useState('/user/dashboard');

  const walletRef = useMemoFirebase(
    () => (firestore && user ? doc(firestore, 'wallets', user.uid) : null),
    [firestore, user],
  );
  const { data: wallet } = useDoc<{ balance: number }>(walletRef);

  React.useEffect(() => {
    try {
      setCollapsed(localStorage.getItem('eatalyft.sidebar') === '1');
    } catch {
      /* noop */
    }
  }, []);

  React.useEffect(() => {
    if (!user || !firestore) return;
    const load = async () => {
      try {
        const snap = await getDoc(doc(firestore, 'users', user.uid));
        if (snap.exists()) {
          const userRole = snap.data().role || 'user';
          setRole(userRole);
          const map: Record<string, string> = {
            admin: '/admin/dashboard',
            dispatch: '/dispatch/dashboard',
            agent: '/agent/dashboard',
            driver: '/driver/dashboard',
            vendor: '/vendor/dashboard',
            handyman: '/handyman/dashboard',
            nanny: '/nanny/dashboard',
            hotel_manager: '/hotel/dashboard',
            agency_manager: '/agency/dashboard',
            sub_agent: '/station/dashboard',
            creator: '/creator/dashboard',
            influencer: '/creator/dashboard',
            accountant: '/ledger/dashboard',
          };
          if (map[userRole]) setDashboardUrl(map[userRole]);
        }
      } catch {
        /* non-fatal */
      }
    };
    void load();
  }, [user, firestore]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMenuOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleSidebar = () => {
    setCollapsed((v) => {
      const next = !v;
      try {
        localStorage.setItem('eatalyft.sidebar', next ? '1' : '0');
      } catch {
        /* noop */
      }
      return next;
    });
  };

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/user/dashboard' || href === '/profile/wallet' || href === '/profile/settings') {
      return pathname.startsWith(href);
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const visible = (item: NavItem) => !item.roles || (role ? item.roles.includes(role) : false);
  const filteredMain = MAIN_NAV.filter(visible);
  const filteredAccount = ACCOUNT_NAV.filter(visible);

  const closeAnd = (fn: () => void) => () => {
    setMenuOpen(false);
    fn();
  };

  const commandItems = (items: NavItem[]) =>
    items.map((item) => ({
      id: item.label,
      label: t(item.label),
      icon: item.icon,
      onSelect: closeAnd(() => {
        if (typeof window !== 'undefined') window.location.assign(item.href);
      }),
    }));

  const paletteGroups = [
    { heading: t('shell_nav'), items: commandItems(filteredMain) },
    { heading: t('shell_account'), items: commandItems(filteredAccount) },
    {
      heading: t('shell_actions'),
      items: [
        {
          id: 'cmd-theme',
          label: t('shell_toggle_theme'),
          icon: resolvedTheme === 'dark' ? Sun : Moon,
          onSelect: closeAnd(() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')),
        },
      ],
    },
  ];

  const handleLogout = () => {
    if (auth) performLogout(auth, '/');
  };

  const balance = wallet?.balance ?? 0;

  return (
    <div className="flex min-h-dvh w-full bg-background">
      <CommandMenu
        open={menuOpen}
        onOpenChange={setMenuOpen}
        groups={paletteGroups}
      />

      {/* Sidebar — desktop */}
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border/70 bg-surface transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[76px]' : 'w-[256px]',
        )}
        aria-label={t('shell_nav')}
      >
        <div className={cn('flex h-16 items-center gap-2.5 border-b border-border/60 px-4', collapsed && 'justify-center px-2')}>
          <Link href="/" className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-base font-extrabold text-white shadow-glow-brand">
            E
          </Link>
          {!collapsed && (
            <Link href="/" className="truncate text-base font-bold tracking-tight text-foreground">
              Eata<span className="text-brand">Lyft</span>
            </Link>
          )}
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          <div>
            {!collapsed && (
              <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                {t('shell_nav')}
              </p>
            )}
            <div className="space-y-1">
              {filteredMain.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  title={collapsed ? t(item.label) : undefined}
                  aria-label={collapsed ? t(item.label) : undefined}
                  className={cn(
                    'flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                    collapsed && 'justify-center px-0',
                    isActive(item.href) && 'bg-brand-soft font-semibold text-brand',
                  )}
                >
                  <item.icon className="size-4 shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">{t(item.label)}</span>}
                </Link>
              ))}
            </div>
          </div>

          <div>
            {!collapsed && (
              <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                {t('shell_account')}
              </p>
            )}
            <div className="space-y-1">
              {filteredAccount.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  title={collapsed ? t(item.label) : undefined}
                  aria-label={collapsed ? t(item.label) : undefined}
                  className={cn(
                    'flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                    collapsed && 'justify-center px-0',
                    isActive(item.href) && 'bg-brand-soft font-semibold text-brand',
                  )}
                >
                  <item.icon className="size-4 shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">{t(item.label)}</span>}
                </Link>
              ))}
            </div>
          </div>
        </nav>

        <div className="border-t border-border/60 p-3">
          {role && role !== 'user' && (
            <Link
              href={dashboardUrl}
              title={collapsed ? t('shell_role_dash') : undefined}
              aria-label={collapsed ? t('shell_role_dash') : undefined}
              className={cn(
                'mb-2 flex h-10 items-center gap-2.5 rounded-xl bg-brand-soft px-3 text-sm font-bold text-brand transition-colors hover:bg-brand-soft-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                collapsed && 'justify-center px-0',
              )}
            >
              <LayoutDashboard className="size-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{t('shell_role_dash')}</span>}
            </Link>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={collapsed ? t('shell_expand') : t('shell_collapse')}
            title={collapsed ? t('shell_expand') : t('shell_collapse')}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {collapsed ? (
              <ChevronsRight className="size-4" aria-hidden="true" />
            ) : (
              <>
                <ChevronsLeft className="size-4" aria-hidden="true" />
                <span>{t('shell_collapse')}</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <Link href="/" className="flex size-9 items-center justify-center rounded-xl bg-brand-gradient text-base font-extrabold text-white shadow-glow-brand lg:hidden">
                E
              </Link>
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label={t('shell_cmd_open')}
                title={t('shell_cmd_open')}
                className="inline-flex h-10 items-center gap-2 rounded-2xl border border-border/70 bg-background/60 px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <Search className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t('shell_search')}</span>
                <kbd className="hidden rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
                  ⌘K
                </kbd>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRevealBalance((v) => !v)}
                aria-label={revealBalance ? t('shell_hide_balance') : t('shell_show_balance')}
                title={revealBalance ? t('shell_hide_balance') : t('shell_show_balance')}
                className="inline-flex h-10 items-center gap-2 rounded-2xl border border-border/70 bg-background/60 px-3.5 text-sm font-semibold text-foreground transition-colors hover:border-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  {t('shell_balance')}
                </span>
                <span className="tabular-nums">
                  {revealBalance ? xaf(balance) : '•••• XAF'}
                </span>
                {revealBalance ? (
                  <EyeOff className="size-4 text-muted-foreground" aria-hidden="true" />
                ) : (
                  <Eye className="size-4 text-muted-foreground" aria-hidden="true" />
                )}
              </button>

              <Link
                href="/notifications"
                aria-label={t('shell_notifications')}
                className="relative inline-flex size-10 items-center justify-center rounded-full border border-border/70 bg-background/60 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <Bell className="size-4" aria-hidden="true" />
                <span className="absolute right-2.5 top-2.5 size-1.5 rounded-full bg-brand" aria-hidden="true" />
              </Link>

              <ThemeToggle size="sm" />

              {!isUserLoading && user && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={user.displayName || 'Account'}
                      className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background"
                    >
                      <Avatar className="size-10 ring-2 ring-border">
                        <AvatarImage src={user.photoURL ?? ''} alt={user.displayName ?? 'User'} />
                        <AvatarFallback className="bg-brand-soft text-sm font-bold text-brand">
                          {getInitials(user.displayName)}
                        </AvatarFallback>
                      </Avatar>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-60 rounded-2xl p-1.5">
                    <DropdownMenuLabel>
                      <p className="text-sm font-bold leading-none text-foreground">
                        {user.displayName || 'User'}
                      </p>
                      <p className="mt-1 truncate text-xs font-normal text-muted-foreground">
                        {user.email}
                      </p>
                      {role && role !== 'user' && (
                        <p className="mt-1.5 inline-flex rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-brand">
                          {ROLE_LABELS[role] ?? role}
                        </p>
                      )}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="cursor-pointer rounded-xl py-2.5">
                      <Link href="/profile/settings">
                        <Settings className="mr-2 size-4 text-brand" aria-hidden="true" />
                        {t('shell_settings')}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={handleLogout} className="cursor-pointer rounded-xl py-2.5 text-error">
                      <LogOut className="mr-2 size-4" aria-hidden="true" />
                      {t('logout')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 pb-28 lg:pb-10">{children}</main>

        {/* Bottom tab bar — mobile */}
        <nav
          aria-label={t('shell_nav')}
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/95 backdrop-blur-xl lg:hidden"
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <div className="grid grid-cols-5">
            {MOBILE_TABS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className={cn(
                  'flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                  isActive(item.href) && 'text-brand',
                )}
              >
                <item.icon className="size-5" aria-hidden="true" />
                {t(item.label)}
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}

export default DashboardShell;