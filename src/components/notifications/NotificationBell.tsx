'use client';

/**
 * NotificationBell — live bell for every PanelTopbar (Phase 1).
 *
 * Same 44px icon-button language as the topbar; dropdown lists latest 6 with
 * unread dots, badge count, mark-all-read, and view-all link. Screen-reader
 * announcements via aria-live on the unread count.
 */
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { useNotifyCenter } from '@/hooks/useNotifyCenter';
import { useTranslation } from '@/lib/i18n';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const iconBtn =
  'flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand';

export function NotificationBell({ viewAllHref = '/notifications' }: { viewAllHref?: string }) {
  const { t } = useTranslation();
  const { items, unread, markRead, markAllRead } = useNotifyCenter();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={t('shell_notifications')} className={`${iconBtn} relative`}>
          <Bell className="size-5" aria-hidden="true" />
          {unread > 0 && (
            <>
              <span
                aria-hidden="true"
                className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand px-1 text-[9px] font-bold leading-none text-brand-fg ring-2 ring-background"
              >
                {unread > 99 ? '99+' : unread}
              </span>
              <span className="sr-only" aria-live="polite">
                {unread} unread
              </span>
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 rounded-2xl p-1.5">
        <DropdownMenuLabel className="flex items-center justify-between px-3 py-2">
          <span>{t('shell_notifications')}</span>
          <span className="flex items-center gap-2">
            {unread > 0 && (
              <>
                <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-brand-fg">{unread}</span>
                <button type="button" onClick={markAllRead} className="text-[11px] font-semibold text-brand hover:underline">
                  Mark all read
                </button>
              </>
            )}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {items.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">{t('shell_palette_none')}</p>
        )}
        {items.slice(0, 6).map((n) => (
          <DropdownMenuItem key={n.id} asChild className="cursor-pointer rounded-xl py-2.5">
            <Link href={n.deepLink || '/notifications'} onClick={() => { if (!n.readAt) void markRead(n.id); }}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{n.title}</span>
                {n.body && <span className="block truncate text-xs text-muted-foreground">{n.body}</span>}
              </span>
              {!n.readAt && <span className="ml-auto size-2 shrink-0 rounded-full bg-brand" aria-hidden="true" />}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="cursor-pointer rounded-xl">
          <Link href={viewAllHref} className="w-full text-center text-sm font-semibold text-brand">
            {t('admin_view_all')}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default NotificationBell;
