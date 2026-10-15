'use client';

/**
 * Stat tiles (web/tablet) computed from REAL loaded data only. A trend
 * percentage renders only when last month's data exists in the loaded set —
 * otherwise no trend. Labels say "recent" because the feed is bounded.
 */
import { useTranslation } from '@/lib/i18n';
import type { ActivityViewItem } from '@/lib/activity';

export interface StatValues {
  spent: number;
  txns: number;
  services: number;
  trendPct: number | null;
}

export function computeStats(items: ActivityViewItem[], now = Date.now()): StatValues {
  const month = new Date(now);
  const startThis = new Date(month.getFullYear(), month.getMonth(), 1).getTime();
  const startLast = new Date(month.getFullYear(), month.getMonth() - 1, 1).getTime();
  const thisMonth = items.filter((i) => i.timestampMs >= startThis);
  const lastMonth = items.filter((i) => i.timestampMs >= startLast && i.timestampMs < startThis);
  const spent = thisMonth.filter((i) => !i.credit && i.amountXaf !== null).reduce((n, i) => n + (i.amountXaf ?? 0), 0);
  const lastSpent = lastMonth.filter((i) => !i.credit && i.amountXaf !== null).reduce((n, i) => n + (i.amountXaf ?? 0), 0);
  const services = new Set(items.map((i) => i.domain)).size;
  const trendPct = lastSpent > 0 ? Math.round(((spent - lastSpent) / lastSpent) * 100) : null;
  return { spent, txns: thisMonth.length, services, trendPct };
}

export function StatTiles({ items }: { items: ActivityViewItem[] }) {
  const { t } = useTranslation();
  const stats = computeStats(items);
  const tiles = [
    { label: t('stats_spent'), value: `${stats.spent.toLocaleString('en-US')} XAF`, trend: stats.trendPct },
    { label: t('stats_txns'), value: String(stats.txns), trend: null },
    { label: t('stats_services'), value: String(stats.services), trend: null },
  ];
  return (
    <div className="hidden grid-cols-3 gap-3 md:grid" role="list" aria-label="Statistics">
      {tiles.map((tile) => (
        <div key={tile.label} role="listitem" className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">{tile.label}</p>
          <p className="mt-1 truncate text-2xl font-black tracking-tight tabular-nums">{tile.value}</p>
          {tile.trend !== null && (
            <p className="mt-1 text-[11px] font-bold text-muted-foreground">
              {tile.trend >= 0 ? '+' : ''}{tile.trend}% vs last month
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
