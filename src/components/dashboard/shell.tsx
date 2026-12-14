'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Bell,
  Bus,
  ChevronsLeft,
  ChevronsRight,
  Gamepad as DockBoxo,
  Gift,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Moon,
  Package,
  Plane,
  Send,
  Settings,
  Sun,
  Wifi,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useAuth, useFirestore } from '@/firebase';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { performLogout } from '@/lib/logout';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useTheme } from 'next-themes';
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
import { BottomPillNav } from '@/components/nav';
import type { BottomPillItem } from '@/components/nav';
import { FloatingDock } from '@/components/dock/FloatingDock';
import { DOCK_ITEMS, dockActiveKey } from '@/components/bottom-nav';
import {
  DockActivity,
  DockHome,
  DockProfile,
  DockServices,
  DockWallet,
} from '@/components/dock/dock-icons';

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
  { label: 'shell_games', href: '/games', icon: DockBoxo },
  { label: 'shell_track', href: '/track', icon: Package },
];

const ACCOUNT_NAV: NavItem[] = [
  { label: 'shell_notifications', href: '/user/notifications', icon: Bell },
  { label: 'shell_settings', href: '/profile/settings', icon: Settings },
];

const MOBILE_TABS: NavItem[] = [
  { label: 'shell_tab_home', href: '/', icon: LayoutDashboard },
  { label: 'shell_tab_wallet', href: '/profile/wallet', icon: Send },
  { label: 'shell_tab_services', href: '/services', icon: LayoutGrid },
  { label: 'shell_tab_activity', href: '/user/notifications', icon: Activity },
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

/* ── Premium user chrome (five IA destinations, pack icons) ────────────────
   Theme variant of THIS shell for the user role only — not a second shell.
   Tablet rail (md–lg) + dark desktop sidebar (lg+). Other roles are untouched.
   Support contact comes from site settings (/api/app-config), never mock data. */

const USER_NAV = [
  { key: 'home', label: 'Home', href: '/user/dashboard', Icon: DockHome },
  { key: 'services', label: 'Services', href: '/user/services', Icon: DockServices },
  { key: 'wallet', label: 'Wallet', href: '/profile/wallet', Icon: DockWallet },
  { key: 'activity', label: 'Activity', href: '/user/activity', Icon: DockActivity },
  { key: 'profile', label: 'Profile', href: '/profile', Icon: DockProfile },
];

function useSupportContact(): { phone?: string; whatsapp?: string } | null {
  const [contact, setContact] = React.useState<{ phone?: string; whatsapp?: string } | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    fetch('/api/app-config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!cancelled && j?.configs?.support_contact) setContact(j.configs.support_contact);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return contact;
}

/** Collapsed icon rail for tablets (768–1023px). Tooltips carry the labels. */
function UserRail({ pathname }: { pathname: string }) {
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <nav
      aria-label="Primary"
      className="sticky top-0 hidden h-dvh w-[76px] shrink-0 flex-col items-center gap-1 border-r border-border/70 bg-surface py-4 md:flex lg:hidden"
    >
      <Link
        href="/user/dashboard"
        aria-label="Eatalyft home"
        className="mb-3 flex size-10 items-center justify-center rounded-xl bg-brand-gradient text-base font-extrabold text-white shadow-glow-brand"
      >
        E
      </Link>
      {USER_NAV.map((item) => {
        const active = isActive(item.href);
        return (
          <Link
            key={item.key}
            href={item.href}
            title={item.label}
            aria-label={item.label}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex size-12 items-center justify-center rounded-2xl transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
              active ? 'bg-brand text-white shadow-lg shadow-brand/25' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            <item.Icon size={22} aria-hidden="true" />
          </Link>
        );
      })}
    </nav>
  );
}

/** Dark premium sidebar for desktop (1024px and up), user role only. */
function UserSidebar({ pathname, collapsed, onToggleCollapse }: { pathname: string; collapsed: boolean; onToggleCollapse: () => void }) {
  const { t } = useTranslation();
  const contact = useSupportContact();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <aside
      aria-label={t('shell_nav')}
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col bg-[#111114] text-zinc-200 transition-[width] duration-200 lg:flex',
        collapsed ? 'w-[76px]' : 'w-[264px]',
      )}
    >
      <div className={cn('flex h-16 shrink-0 items-center gap-2.5 border-b border-white/10 px-4', collapsed && 'justify-center px-2')}>
        <Link
          href="/user/dashboard"
          aria-label="Eatalyft home"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-base font-extrabold text-white shadow-glow-brand"
        >
          E
        </Link>
        {!collapsed && (
          <span className="truncate text-base font-bold tracking-tight text-white">
            Eata<span className="text-brand">Lyft</span>
          </span>
        )}
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary">
        {USER_NAV.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.key}
              href={item.href}
              title={collapsed ? item.label : undefined}
              aria-label={collapsed ? item.label : undefined}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                collapsed && 'justify-center px-0',
                active ? 'bg-brand font-bold text-white shadow-lg shadow-brand/25' : 'text-zinc-400 hover:bg-white/5 hover:text-white',
              )}
            >
              <item.Icon size={20} aria-hidden="true" className="shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-white/10 p-3">
        {!collapsed && contact && (contact.phone || contact.whatsapp) && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-400">Support</p>
            {contact.phone && (
              <a href={`tel:${contact.phone.replace(/\s/g, '')}`} className="mt-1 block truncate text-sm font-bold text-white no-underline hover:text-brand">
                {contact.phone}
              </a>
            )}
            {contact.whatsapp && (
              <a href={`https://wa.me/${contact.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener" className="mt-0.5 block truncate text-xs text-zinc-400 no-underline hover:text-white">
                WhatsApp chat
              </a>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? t('shell_expand') : t('shell_collapse')}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium text-zinc-400 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {collapsed ? <ChevronsRight className="size-4" aria-hidden="true" /> : (
            <>
              <ChevronsLeft className="size-4" aria-hidden="true" />
              <span>{t('shell_collapse')}</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}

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
  const [role, setRole] = React.useState<string | null>(null);
  const { activities } = useUserNotifications(user?.uid);
  const unreadCount = activities.filter((a) => !(a as { read?: boolean }).read).length;
  const [dashboardUrl, setDashboardUrl] = React.useState('/user/dashboard');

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

  const mobileTabs: BottomPillItem[] = MOBILE_TABS.map((item) => ({
    href: item.href,
    label: t(item.label),
    Icon: item.icon as LucideIcon,
    match: (pathnameValue: string) => isActive(item.href),
  }));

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

  // Premium user chrome (tablet rail + dark desktop sidebar) applies to the
  // user role only; every other role keeps the shell exactly as before.
  const isUserSurface = !role || role === 'user';

  return (
    <div className="flex min-h-dvh w-full bg-background">
      <CommandMenu
        open={menuOpen}
        onOpenChange={setMenuOpen}
        groups={paletteGroups}
      />

      {isUserSurface && <UserRail pathname={pathname} />}
      {isUserSurface && (
        <UserSidebar pathname={pathname} collapsed={collapsed} onToggleCollapse={toggleSidebar} />
      )}

      {/* Sidebar — desktop (non-user roles; unchanged) */}
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border/70 bg-surface transition-[width] duration-200',
          isUserSurface ? 'lg:hidden' : 'lg:flex',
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
                    isActive(item.href) && 'bg-brand-soft font-semibold text-brand-red-text',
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
                    isActive(item.href) && 'bg-brand-soft font-semibold text-brand-red-text',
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
        <header className="sticky top-3 z-40 mx-3 mt-3 rounded-full border border-border/70 bg-background/90 shadow-[0_10px_30px_rgba(15,23,42,0.12)] backdrop-blur-xl md:mx-0 md:mt-0 md:top-0 md:rounded-none md:border-x-0 md:border-t-0 md:shadow-none">
          <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link href="/user/dashboard" className="flex items-center gap-2.5 lg:hidden">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-base font-extrabold text-white shadow-glow-brand">
                  E
                </span>
                <span className="text-base font-black tracking-tight text-foreground">
                  Eata<span className="text-brand">Lyft</span>
                </span>
              </Link>
            </div>

            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                href="/user/notifications"
                aria-label={t('shell_notifications')}
                className="relative inline-flex items-center gap-1 px-1.5 py-1 text-foreground transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <Bell
                  className={cn(
                    'size-5 transition-transform',
                    unreadCount > 0 && 'origin-top animate-bounce text-brand',
                  )}
                  aria-hidden="true"
                />
                {unreadCount > 0 && (
                  <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>

              {!isUserLoading && user && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={user.displayName || 'Account'}
                      className="flex min-w-0 items-center gap-2.5 rounded-full py-1 pl-1 pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background"
                    >
                      <span className="hidden max-w-32 truncate text-sm font-bold text-foreground min-[420px]:block">
                        {(user.displayName || 'User').split(' ')[0]}
                      </span>
                      <Avatar className="size-10 shrink-0 ring-2 ring-border">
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

        {/* User role: premium FloatingDock (< md), icon rail (md–lg). */}
        {isUserSurface && (
          <div className="md:hidden">
            <FloatingDock
              items={DOCK_ITEMS.map(({ match, ...rest }) => rest)}
              activeKey={dockActiveKey(pathname)}
              ariaLabel={t('shell_nav')}
            />
          </div>
        )}
        {/* Bottom pill nav — other roles only (< lg). User surfaces use the
            FloatingDock (< md), the rail (md–lg) and the sidebar (lg+). */}
        {!isUserSurface && (
          <BottomPillNav
            items={mobileTabs}
            ariaLabel={t('shell_nav')}
            hideBreakpoint="lg"
          />
        )}
      </div>
    </div>
  );
}

export default DashboardShell;
