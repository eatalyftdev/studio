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
import { PanelSidebar, type SidebarProfile } from './PanelSidebar';
import { PanelTopbar, type NotificationItem } from './PanelTopbar';
import { CommandPalette, paletteItemsFromGroups, type PaletteItem } from './CommandPalette';
import { AnimatedHamburger, MobileNavDrawer } from '@/components/nav';
import { useHardNavFallback } from './use-hard-nav-fallback';
import type { BottomPillItem } from '@/components/nav';
import { FloatingDock } from '@/components/dock/FloatingDock';
import { RoleDock, dockActiveKey, type RoleDockProps } from '@/components/dock/role-dock';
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
  useHardNavFallback();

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

  const pillItems: BottomPillItem[] = tabs.map((tab) => ({
    href: tab.href,
    label: tab.label,
    Icon: tab.icon,
  }));

  // Shared mobile dock: every panel renders the same RoleDock chrome.
  // Panels with configured tabs keep their permission-filtered items;
  // panels with empty bottomTabs (agency/station/hotel/handyman/nanny)
  // fall back to the static per-role tabs. Admin has no role config and
  // keeps its resolved items on the bare FloatingDock.
  const dockRole: RoleDockProps['role'] | undefined = (
    {
      agency: 'agency',
      station: 'station',
      vendor: 'vendor',
      dispatch: 'dispatch',
      ledger: 'ledger',
      hotel: 'hotel',
      handyman: 'handyman',
      nanny: 'nanny',
      creator: 'creator',
      realtor: 'realtor',
    } as const
  )[config.id as string] as RoleDockProps['role'] | undefined;

  const dockItems = pillItems.map((tab, i) => ({
    key: `${tab.href}-${i}`,
    label: tab.label,
    href: tab.href,
    icon: <tab.Icon size={24} />,
    iconActive: <tab.Icon size={24} />,
  }));

  const dockCenterAction = centerAction
    ? {
        kind: 'toggle' as const,
        label: centerAction.label,
        activeLabel: centerAction.activeLabel,
        Icon: centerAction.icon,
        active: centerAction.active,
        onToggle: centerAction.onToggle,
        ariaLabel: centerAction.active ? (centerAction.activeLabel ?? centerAction.label) : centerAction.label,
      }
    : undefined;

  return (
    <div className="flex min-h-dvh w-full bg-background" data-scroll-owner="document">
      <PanelSidebar
        config={config}
        pathname={pathname}
        can={can}
        counts={counts}
        profile={sidebarProfile}
        footerCard={footerCard}
      />

      {/* Mobile off-canvas drawer */}
      <MobileNavDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={`${config.title} menu`}
        description={config.title}
        side="left"
        widthClass="w-[300px]"
      >
        <div onClick={() => setDrawerOpen(false)}>
          <PanelSidebar config={config} pathname={pathname} can={can} counts={counts} profile={sidebarProfile} footerCard={footerCard} alwaysVisible />
        </div>
      </MobileNavDrawer>

      <div className="flex min-w-0 flex-1 flex-col">
        <div
          className="sticky top-0 z-40 border-b border-border/50 bg-background/95 backdrop-blur-md"
          style={{
            paddingTop: 'var(--safe-top)',
            paddingLeft: 'var(--safe-left)',
            paddingRight: 'var(--safe-right)',
          }}
        >
          <div className="flex items-center gap-1">
            {/* Mobile menu button */}
            <AnimatedHamburger
              open={drawerOpen}
              onOpenChange={setDrawerOpen}
              openLabel="Open menu"
              closeLabel="Close menu"
              className="ml-2 md:hidden"
            />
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
        </div>

        <main tabIndex={-1} className="w-full flex-1 pb-28 md:pb-10">
          <div className="mx-auto w-full max-w-7xl p-4 md:p-6 lg:p-8">{children}</div>
        </main>

        {/* Mobile dock — same shared RoleDock chrome on every panel */}
        {(pillItems.length > 0 || centerAction || dockRole) && (
          dockRole ? (
            <RoleDock
              role={dockRole}
              items={pillItems.length > 0 ? dockItems : undefined}
              centerAction={dockCenterAction}
              ariaLabel="Primary"
            />
          ) : (
            <div className="md:hidden">
              <FloatingDock
                items={dockItems}
                activeKey={dockActiveKey(dockItems, pathname)}
                ariaLabel="Primary"
                centerAction={dockCenterAction}
              />
            </div>
          )
        )}
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} items={paletteItems} />
    </div>
  );
}

export default PanelShell;
