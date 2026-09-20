'use client';

/**
 * PanelShell — ONE shared layout for every ops panel (Phase 2).
 *
 * Sidebar (desktop) + off-canvas drawer + bottom tab bar (mobile) + topbar
 * with breadcrumbs + Cmd+K palette. Panels theme it via `PanelConfig`
 * (title, accent chip) — never by copy-pasting chrome.
 *
 * Permission hiding is UX only: `can()` filters nav items; every route must
 * still verify server-side (withAdminAuth / layout guards stay untouched).
 */
import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { PanelSidebar, type SidebarProfile } from './PanelSidebar';
import { PanelTopbar, type NotificationItem } from './PanelTopbar';
import { CommandPalette, paletteItemsFromGroups, type PaletteItem } from './CommandPalette';
import type { CanAccess, PanelConfig } from './panel-config';
import { allowAll } from './panel-config';
import type { LucideIcon } from 'lucide-react';

export interface ShellCenterAction {
  label: string;
  activeLabel?: string;
  icon: LucideIcon;
  active: boolean;
  onToggle: () => void;
}

export interface ShellNotifications {
  items: NotificationItem[];
  unread: number;
  viewAllHref?: string;
}

function resolveLabel(t: (k: string) => string, label: string, labelKey?: string): string {
  if (!labelKey) return label;
  const v = t(labelKey);
  return v === labelKey ? label : v;
}

function gridCols(n: number): string {
  if (n <= 2) return 'grid-cols-2';
  if (n === 3) return 'grid-cols-3';
  if (n === 4) return 'grid-cols-4';
  if (n === 5) return 'grid-cols-5';
  return 'grid-cols-6';
}

function TabCell({ href, label, Icon, pathname }: { href: string; label: string; Icon: React.ComponentType<{ className?: string }>; pathname: string }) {
  const active = pathname === href || pathname.startsWith(href + '/');
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'relative flex min-h-[60px] flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors',
          active ? 'text-brand' : 'text-muted-foreground',
        )}
      >
        {active && (
          <span aria-hidden="true" className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-brand" />
        )}
        <Icon className="size-5" aria-hidden="true" />
        <span className="max-w-full truncate px-1">{label}</span>
      </Link>
    </li>
  );
}

export function PanelShell({
  config,
  can = allowAll,
  counts,
  profile,
  sidebarProfile,
  notifications,
  showCurrency = false,
  wallet,
  paletteActions = [],
  footerCard,
  centerAction,
  children,
}: {
  config: PanelConfig;
  can?: CanAccess;
  counts?: Record<string, number | string>;
  profile?: { name: string; role: string; avatarUrl?: string; links: Array<{ href: string; label: string }>; onLogout: () => void };
  sidebarProfile?: SidebarProfile;
  notifications?: ShellNotifications;
  showCurrency?: boolean;
  wallet?: { label: string; href: string };
  paletteActions?: PaletteItem[];
  footerCard?: React.ReactNode;
  /** Central raised action in the mobile tab bar (e.g. Live/online toggle). */
  centerAction?: ShellCenterAction;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useTranslation();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);

  // Cmd+K / Ctrl+K opens the palette.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const visibleGroups = React.useMemo(
    () =>
      config.groups
        .map((g) => ({
          label: resolveLabel(t, g.label, g.labelKey),
          items: g.items
            .filter((i) => can(i.permission))
            .map((i) => ({ ...i, label: resolveLabel(t, i.label, i.labelKey) })),
        }))
        .filter((g) => g.items.length > 0),
    [config, can, t],
  );

  // Breadcrumbs: group label + active item label.
  const crumbs = React.useMemo(() => {
    for (const g of visibleGroups) {
      for (const item of g.items) {
        if (pathname === item.href || pathname.startsWith(item.href + '/')) {
          return [{ label: g.label }, { label: item.label }];
        }
        const child = item.children?.find((c) => pathname === c.href || pathname.startsWith(c.href + '/'));
        if (child) return [{ label: g.label }, { label: item.label, href: item.href }, { label: child.label }];
      }
    }
    return [{ label: config.title }];
  }, [visibleGroups, pathname, config.title]);

  const paletteItems = React.useMemo(
    () => [
      ...paletteItemsFromGroups(visibleGroups, (href) => router.push(href)),
      ...paletteActions.map((a) => ({ ...a, onSelect: a.onSelect })),
    ],
    [visibleGroups, paletteActions, router],
  );

  // Mobile bottom tabs: configured hrefs resolved against visible items.
  const flatItems = React.useMemo(() => visibleGroups.flatMap((g) => g.items), [visibleGroups]);
  const tabHrefs = config.bottomTabs ?? flatItems.slice(0, 4).map((i) => i.href);
  const tabs = tabHrefs
    .map((href) => flatItems.find((i) => i.href === href))
    .filter((i): i is (typeof flatItems)[number] => Boolean(i))
    .slice(0, 5);

  return (
    <div className="flex min-h-dvh w-full bg-background">
      <PanelSidebar
        config={config}
        pathname={pathname}
        can={can}
        counts={counts}
        profile={sidebarProfile}
        footerCard={footerCard}
      />

      {/* Mobile off-canvas drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="w-[300px] overflow-y-auto p-0" aria-label={`${config.title} menu`}>
          <SheetTitle className="sr-only">{config.title} menu</SheetTitle>
          <div onClick={() => setDrawerOpen(false)}>
            <PanelSidebar config={config} pathname={pathname} can={can} counts={counts} profile={sidebarProfile} footerCard={footerCard} alwaysVisible />
          </div>
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-1">
          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={t('admin_open_menu')}
            className="ml-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand md:hidden"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="17" x2="20" y2="17" />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <PanelTopbar
              crumbs={crumbs}
              onOpenPalette={() => setPaletteOpen(true)}
              notifications={notifications}
              showCurrency={showCurrency}
              wallet={wallet}
              profile={profile}
            />
          </div>
        </div>

        <main id="main-content" tabIndex={-1} className="w-full flex-1 pb-24 md:pb-10">
          <div className="mx-auto w-full max-w-7xl p-4 md:p-6 lg:p-8">{children}</div>
        </main>

        {/* Mobile bottom tab bar (top actions + optional center toggle) */}
        {(tabs.length > 0 || centerAction) && (
          <nav
            aria-label="Primary"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-background/95 backdrop-blur-md md:hidden"
          >
            <ul className={cn('grid', gridCols(tabs.length + (centerAction ? 1 : 0)))}>
              {tabs.slice(0, Math.ceil(tabs.length / 2)).map((tab) => (
                <TabCell key={tab.href} href={tab.href} label={tab.label} Icon={tab.icon} pathname={pathname} />
              ))}
              {centerAction && (
                <li className="flex items-start justify-center">
                  <button
                    type="button"
                    onClick={centerAction.onToggle}
                    aria-pressed={centerAction.active}
                    aria-label={centerAction.active ? (centerAction.activeLabel ?? centerAction.label) : centerAction.label}
                    className="relative -top-5 flex size-16 items-center justify-center rounded-full border-4 border-background shadow-pop transition-transform duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    style={{ background: 'var(--el-brand-gradient)' }}
                  >
                    <centerAction.icon className={cn('size-7 text-brand-fg', centerAction.active && 'animate-pulse')} aria-hidden="true" />
                    <span className="absolute -bottom-5 whitespace-nowrap text-[8px] font-black uppercase tracking-[0.2em] text-muted-foreground">
                      {centerAction.active ? (centerAction.activeLabel ?? centerAction.label) : centerAction.label}
                    </span>
                  </button>
                </li>
              )}
              {tabs.slice(Math.ceil(tabs.length / 2)).map((tab) => (
                <TabCell key={tab.href} href={tab.href} label={tab.label} Icon={tab.icon} pathname={pathname} />
              ))}
            </ul>
          </nav>
        )}
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} items={paletteItems} />
    </div>
  );
}

export default PanelShell;
