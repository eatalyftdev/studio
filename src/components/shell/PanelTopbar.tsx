'use client';

/**
 * PanelTopbar — shared topbar for every PanelShell (Phase 2).
 *
 * Breadcrumbs, Cmd+K palette button, notifications center, currency
 * selector, EN/FR toggle, theme toggle, optional wallet chip, profile menu.
 * All controls are 44px-touch-safe icon buttons with aria-labels.
 */
import * as React from 'react';
import Link from 'next/link';
import { Bell, ChevronRight, Search, Wallet } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { CurrencyToggle } from '@/components/marketing/currency-toggle';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { LucideIcon } from 'lucide-react';
import { NotificationBell } from '@/components/notifications/NotificationBell';

export interface Crumb {
  label: string;
  href?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  subtitle?: string;
  time?: string;
  unread?: boolean;
  icon?: LucideIcon;
}

export interface TopbarProfile {
  name: string;
  role: string;
  avatarUrl?: string;
  links: Array<{ href: string; label: string; icon?: LucideIcon }>;
  onLogout: () => void;
}

const iconBtn =
  'flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand';

export function PanelTopbar({
  crumbs,
  onOpenPalette,
  notifications,
  showCurrency = false,
  wallet,
  profile,
}: {
  crumbs: Crumb[];
  onOpenPalette: () => void;
  notifications?: { items: NotificationItem[]; unread: number; viewAllHref?: string };
  showCurrency?: boolean;
  wallet?: { label: string; href: string };
  profile?: TopbarProfile;
}) {
  const { t, language, setLanguage } = useTranslation();
  const { theme, setTheme } = useTheme();

  return (
    <div className="flex h-16 w-full items-center gap-2 px-3 md:px-5">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-1 text-sm">
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1;
            return (
              <li key={i} className="flex min-w-0 items-center gap-1">
                {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                {c.href && !last ? (
                  <Link href={c.href} className="truncate font-medium text-muted-foreground hover:text-foreground">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current={last ? 'page' : undefined} className="truncate font-bold text-foreground">
                    {c.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Palette trigger */}
      <button
        type="button"
        onClick={onOpenPalette}
        aria-label={t('shell_cmd_open')}
        className="hidden h-11 items-center gap-2 rounded-full border border-border bg-muted/50 px-4 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand md:flex"
      >
        <Search className="size-4" aria-hidden="true" />
        <span className="hidden lg:inline">{t('shell_search')}</span>
        <kbd className="rounded-md border border-border bg-background px-1.5 py-0.5 text-[10px] font-bold">⌘K</kbd>
      </button>
      <button type="button" onClick={onOpenPalette} aria-label={t('shell_cmd_open')} className={iconBtn + ' md:hidden'}>
        <Search className="size-5" aria-hidden="true" />
      </button>

      {showCurrency && <CurrencyToggle />}

      {wallet && (
        <Link
          href={wallet.href}
          className="hidden h-11 items-center gap-2 rounded-full bg-brand-soft px-4 text-sm font-bold text-brand-red-text transition-transform duration-200 hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:flex"
        >
          <Wallet className="size-4" aria-hidden="true" />
          {wallet.label}
        </Link>
      )}

      {/* Language */}
      <button
        type="button"
        onClick={() => setLanguage(language === 'en' ? 'fr' : 'en')}
        aria-label={t('aria_lang_toggle')}
        className="hidden h-11 min-w-[44px] items-center justify-center rounded-full px-2 text-xs font-bold text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:flex"
      >
        {language === 'en' ? 'EN' : 'FR'}
      </button>

      {/* Theme */}
      <button
        type="button"
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        aria-label={t('shell_toggle_theme')}
        className={iconBtn + ' hidden sm:flex'}
      >
        {theme === 'dark' ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}
      </button>

      {/* Notifications — live bell unless the caller passes static items (back-compat) */}
      {!notifications && <NotificationBell />}
      {notifications && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label={t('shell_notifications')} className={`${iconBtn} relative`}>
              <Bell className="size-5" aria-hidden="true" />
              {notifications.unread > 0 && (
                <span className="absolute right-2 top-2 size-2 animate-pulse rounded-full bg-brand ring-2 ring-background" aria-hidden="true" />
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 rounded-2xl p-1.5">
            <DropdownMenuLabel className="flex items-center justify-between px-3 py-2">
              <span>{t('shell_notifications')}</span>
              {notifications.unread > 0 && (
                <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-brand-fg">
                  {notifications.unread}
                </span>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {notifications.items.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">{t('shell_palette_none')}</p>
            )}
            {notifications.items.slice(0, 6).map((n) => (
              <DropdownMenuItem key={n.id} className="cursor-pointer rounded-xl py-2.5">
                {n.icon && <n.icon className="mr-2 size-4 shrink-0 text-brand" aria-hidden="true" />}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{n.title}</span>
                  {n.subtitle && <span className="block truncate text-xs text-muted-foreground">{n.subtitle}</span>}
                </span>
                {n.unread && <span className="ml-auto size-2 shrink-0 rounded-full bg-brand" aria-hidden="true" />}
              </DropdownMenuItem>
            ))}
            {notifications.viewAllHref && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild className="cursor-pointer rounded-xl">
                  <Link href={notifications.viewAllHref} className="w-full text-center text-sm font-semibold text-brand">
                    {t('admin_view_all')}
                  </Link>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {/* Profile */}
      {profile && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={profile.name}
              className="flex size-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Avatar className="size-9 ring-2 ring-border">
                <AvatarImage src={profile.avatarUrl ?? ''} alt={profile.name} />
                <AvatarFallback className="bg-brand-soft text-sm font-bold text-brand">
                  {profile.name.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 rounded-2xl p-1.5">
            <DropdownMenuLabel>
              <p className="truncate text-sm font-bold">{profile.name}</p>
              <p className="truncate text-xs font-normal text-muted-foreground">{profile.role}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {profile.links.map((l) => (
              <DropdownMenuItem key={l.href} asChild className="cursor-pointer rounded-xl py-2.5">
                <Link href={l.href}>
                  {l.icon && <l.icon className="mr-2 size-4" aria-hidden="true" />}
                  {l.label}
                </Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator className="sm:hidden" />
            <DropdownMenuItem onSelect={() => setLanguage(language === 'en' ? 'fr' : 'en')} className="cursor-pointer rounded-xl py-2.5 sm:hidden">
              {language === 'en' ? 'Français (FR)' : 'English (EN)'}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="cursor-pointer rounded-xl py-2.5 sm:hidden">
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={profile.onLogout} className="cursor-pointer rounded-xl py-2.5 text-error">
              {t('admin_logout')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

export default PanelTopbar;
