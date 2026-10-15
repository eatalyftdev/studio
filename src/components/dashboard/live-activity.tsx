'use client';

/**
 * Live Activity widget — latest events from the shared activity mapper.
 * Color-coded tiles (--ey-tile-*), signed whole-XAF amounts, localized
 * relative time, pending/failed chips, tap opens the receipt drawer.
 * Skeleton + empty art (pack) + error states.
 */
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { relativeTime, type ActivityViewItem } from '@/lib/activity';

const GLYPH: Record<string, string> = {
  bus: '/dashboard-assets/icons/bus.svg',
  hotel: '/dashboard-assets/icons/hotel.svg',
  handyman: '/dashboard-assets/icons/handyman.svg',
  nanny: '/dashboard-assets/icons/nanny.svg',
  other: '/dashboard-assets/icons/receipt.svg',
};

export function LiveActivity({
  items,
  loading,
  error,
  onRetry,
  onOpen,
}: {
  items: ActivityViewItem[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onOpen: (item: ActivityViewItem) => void;
}) {
  const { t, language } = useTranslation();

  return (
    <section aria-label={t('activity_title')} className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <span className="relative flex size-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
          </span>
          {t('activity_title')}
        </h3>
        <Link href="/user/activity" prefetch={false} className="text-xs font-bold text-brand no-underline">
          {t('activity_view_all')} →
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading activity">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-secondary" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-destructive/40 p-4 text-center" role="alert">
          <p className="text-sm text-muted-foreground">{error}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="mt-3 h-11 rounded-xl bg-brand px-5 text-xs font-black uppercase tracking-widest text-brand-fg">
              Retry
            </button>
          )}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border/70 px-6 py-8 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/dashboard-assets/empty-states/empty-activity.svg" alt="" aria-hidden className="h-20 w-auto" loading="lazy" />
          <p className="text-xs text-muted-foreground">No recent activity</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.slice(0, 8).map((it) => (
            <li key={it.id}>
              <button
                type="button"
                onClick={() => onOpen(it)}
                className="ey-card flex w-full items-center gap-3 rounded-2xl border border-border/60 bg-card p-3 text-left shadow-sm"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: `var(--ey-tile-${it.domain === 'bus' ? 'orange' : it.domain === 'hotel' ? 'blue' : it.domain === 'handyman' ? 'green' : it.domain === 'nanny' ? 'pink' : 'purple'}-bg)`, color: `var(--ey-tile-${it.domain === 'bus' ? 'orange' : it.domain === 'hotel' ? 'blue' : it.domain === 'handyman' ? 'green' : it.domain === 'nanny' ? 'pink' : 'purple'}-fg)` }} aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={GLYPH[it.domain]} alt="" aria-hidden className="size-5" loading="lazy" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-foreground">{it.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{it.subtitle} · {relativeTime(it.timestampMs, language)}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {it.amountXaf !== null && (
                    <span className={cn('text-sm font-black tabular-nums', it.credit ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground')}>
                      {it.credit ? '+' : '−'}{it.amountXaf.toLocaleString('en-US')}
                    </span>
                  )}
                  {(it.status === 'UPCOMING' || it.status === 'ACTIVE') && (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
                      {it.status === 'ACTIVE' ? 'Active' : 'Upcoming'}
                    </span>
                  )}
                  {it.status === 'CANCELLED' && (
                    <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-destructive">
                      Cancelled
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
