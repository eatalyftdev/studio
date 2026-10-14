'use client';

/**
 * PanelSidebar — shared collapsible sidebar for every PanelShell (Phase 2).
 *
 * Grouped sections with uppercase labels, animated active pill (layoutId),
 * tooltips when collapsed, nested sub-menus, count badges, search-to-filter,
 * pinned favorites, sticky header/footer, profile + role switcher footer.
 * Transform/opacity animation only; reduced-motion degrades to fades.
 */
import * as React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, ChevronsLeft, ChevronsRight, LogOut, Pin, PinOff, Search } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { CanAccess, PanelConfig, PanelNavItem } from './panel-config';
import { allowAll } from './panel-config';

export interface SidebarProfile {
  name: string;
  role: string;
  avatarUrl?: string;
  onLogout: () => void;
}

function label(t: (k: string) => string, item: { label: string; labelKey?: string }): string {
  if (!item.labelKey) return item.label;
  const v = t(item.labelKey);
  return v === item.labelKey ? item.label : v;
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + '/');
}

function NavRow({
  item,
  pathname,
  pillId,
  collapsed,
  counts,
  fav,
  onToggleFav,
}: {
  item: PanelNavItem;
  pathname: string;
  pillId: string;
  collapsed: boolean;
  counts?: Record<string, number | string>;
  fav: boolean;
  onToggleFav: () => void;
}) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = React.useState(() =>
    item.children?.some((c) => isActive(pathname, c.href)) ?? false,
  );
  const active = isActive(pathname, item.href);
  const text = label(t, item);
  const badge = item.badge ?? (item.countKey && counts?.[item.countKey] != null ? String(counts[item.countKey]) : null);

  const row = (
    <Link
      href={item.href}
      // Large sidebars (admin has 60+ links) would otherwise prefetch every
      // route on hover/idle, hammering RSC endpoints and tripping the "works
      // only in a new tab" version-skew failure. Only the active row
      // prefetches; everything else navigates on demand.
      prefetch={active ? true : false}
      aria-current={active ? 'page' : undefined}
      onClick={item.children ? (e) => { e.preventDefault(); setOpen((v) => !v); } : undefined}
      className={cn(
        'relative flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
        active ? 'text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
        collapsed && 'justify-center px-0',
      )}
    >
      {active && (
        <motion.span
          layoutId={pillId}
          aria-hidden="true"
          className="absolute inset-0 rounded-xl bg-brand-soft"
          transition={reduceMotion ? { duration: 0.15 } : { duration: 0.2, ease: 'easeOut' }}
        />
      )}
      <item.icon className="relative size-5 shrink-0" aria-hidden="true" />
      {!collapsed && (
        <>
          <span className="relative flex-1 truncate">{text}</span>
          {badge && (
            <span className="relative rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-brand-fg">
              {badge}
            </span>
          )}
          {item.children && (
            <ChevronDown className={cn('relative size-4 transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
          )}
          <button
            type="button"
            aria-label={fav ? t('admin_unpin') : t('admin_pin')}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggleFav(); }}
            className="relative flex size-8 shrink-0 items-center justify-center rounded-md opacity-0 transition-opacity hover:bg-muted focus-visible:opacity-100 group-hover/row:opacity-100"
          >
            {fav ? <PinOff className="size-3.5" aria-hidden="true" /> : <Pin className="size-3.5" aria-hidden="true" />}
          </button>
        </>
      )}
    </Link>
  );

  return (
    <div className="group/row">
      {collapsed ? (
        <Tooltip delayDuration={200}>
          <TooltipTrigger asChild>{row}</TooltipTrigger>
          <TooltipContent side="right">{text}</TooltipContent>
        </Tooltip>
      ) : (
        row
      )}
      {item.children && !collapsed && (
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              <div className="ml-5 border-l border-border/60 pl-2">
                {item.children.map((child) => (
                  <Link
                    key={child.href}
                    href={child.href}
                    prefetch={false}
                    aria-current={isActive(pathname, child.href) ? 'page' : undefined}
                    className={cn(
                      'flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors duration-200',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                      isActive(pathname, child.href)
                        ? 'bg-brand-soft font-semibold text-foreground'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    <child.icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{label(t, child)}</span>
                  </Link>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}

export function PanelSidebar({
  config,
  pathname,
  can = allowAll,
  counts,
  profile,
  footerCard,
  alwaysVisible = false,
}: {
  config: PanelConfig;
  pathname: string;
  can?: CanAccess;
  counts?: Record<string, number | string>;
  profile?: SidebarProfile;
  footerCard?: React.ReactNode;
  /** Render even below md (used inside the mobile drawer). */
  alwaysVisible?: boolean;
}) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [favs, setFavs] = React.useState<string[]>([]);
  const storageKey = `panel-shell:${config.id}`;
  const favKey = `panel-fav:${config.id}`;

  React.useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(`${storageKey}:collapsed`) === '1');
      setFavs(JSON.parse(localStorage.getItem(favKey) || '[]'));
    } catch { /* storage unavailable */ }
  }, [storageKey, favKey]);

  const toggleCollapsed = () => {
    setCollapsed((v) => {
      try { localStorage.setItem(`${storageKey}:collapsed`, v ? '0' : '1'); } catch { /* ignore */ }
      return !v;
    });
  };

  const toggleFav = (href: string) => {
    setFavs((f) => {
      const next = f.includes(href) ? f.filter((h) => h !== href) : [...f, href];
      try { localStorage.setItem(favKey, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const visibleGroups = React.useMemo(
    () =>
      config.groups
        .map((g) => ({ ...g, items: g.items.filter((i) => can(i.permission)) }))
        .filter((g) => g.items.length > 0),
    [config, can],
  );

  const q = query.trim().toLowerCase();
  const filteredGroups = React.useMemo(() => {
    if (!q) return visibleGroups;
    return visibleGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (i) =>
            label(t, i).toLowerCase().includes(q) ||
            i.children?.some((c) => label(t, c).toLowerCase().includes(q)),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [visibleGroups, q, t]);

  const allItems = React.useMemo(() => visibleGroups.flatMap((g) => g.items), [visibleGroups]);
  const favItems = allItems.filter((i) => favs.includes(i.href));
  const pillId = `nav-pill-${config.id}`;

  return (
    <aside
      aria-label={`${config.title} navigation`}
      className={cn(
        'sticky top-0 h-screen self-start shrink-0 flex-col border-r border-border/50 bg-surface transition-[width] duration-200 ease-out supports-[height:100dvh]:h-dvh',
        alwaysVisible ? 'flex w-[280px]' : 'hidden md:flex',
        !alwaysVisible && (collapsed ? 'w-[76px]' : 'w-[264px]'),
      )}
    >
      {/* Sticky header */}
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-border/50 px-4">
        <Link href={config.homeHref} className="flex min-w-0 flex-1 items-center gap-3" aria-label={`${config.title} home`}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-xl font-black italic text-brand-fg shadow-glow-brand">
            {config.title.charAt(0)}
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate text-sm font-black uppercase tracking-tight">{config.title}</span>
              <span className="block truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {config.accent}
              </span>
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? t('shell_expand') : t('shell_collapse')}
          aria-expanded={!collapsed}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {collapsed ? <ChevronsRight className="size-4" aria-hidden="true" /> : <ChevronsLeft className="size-4" aria-hidden="true" />}
        </button>
      </div>

      {/* Search (expanded only) */}
      {!collapsed && (
        <div className="shrink-0 px-3 pt-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('shell_search')}
              aria-label={t('shell_search')}
              className="h-10 w-full rounded-xl border border-transparent bg-muted/50 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </div>
        </div>
      )}

      {/* Scrollable nav */}
      <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3" aria-label="Primary">
        {favItems.length > 0 && !q && (
          <div className="mb-3">
            {!collapsed && (
              <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                {t('shell_favorites')}
              </p>
            )}
            <div className="space-y-1">
              {favItems.map((item) => (
                <NavRow key={item.href} item={item} pathname={pathname} pillId={pillId} collapsed={collapsed} counts={counts} fav onToggleFav={() => toggleFav(item.href)} />
              ))}
            </div>
          </div>
        )}
        {filteredGroups.map((group) => (
          <div key={group.label} className="mb-3">
            {!collapsed && (
              <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                {(() => { const v = group.labelKey ? t(group.labelKey) : group.label; return v === group.labelKey ? group.label : v; })()}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => (
                <NavRow key={item.label} item={item} pathname={pathname} pillId={pillId} collapsed={collapsed} counts={counts} fav={favs.includes(item.href)} onToggleFav={() => toggleFav(item.href)} />
              ))}
            </div>
          </div>
        ))}
        {filteredGroups.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t('shell_palette_none')}</p>
        )}
      </nav>

      {/* Sticky footer */}
      <div className="shrink-0 border-t border-border/50 p-3">
        {footerCard}
        {profile && (
          <div className={cn('flex items-center gap-3 rounded-xl bg-muted/40 p-2.5', collapsed && 'justify-center p-2')}>
            <Avatar className="size-9 shrink-0">
              <AvatarImage src={profile.avatarUrl ?? ''} alt={profile.name} />
              <AvatarFallback className="bg-brand-soft text-sm font-bold text-brand-red-text">
                {profile.name.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{profile.name}</span>
                  <span className="block truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {profile.role}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={profile.onLogout}
                  aria-label={t('admin_logout')}
                  className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

export default PanelSidebar;
