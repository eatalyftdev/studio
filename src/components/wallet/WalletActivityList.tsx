'use client';

import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export interface WalletActivity {
  id: string;
  title: string;
  subtitle?: string;
  amountMinor: number;
  credit: boolean;
  status: 'pending' | 'processing' | 'success' | 'completed' | 'failed';
}

interface WalletActivityListProps {
  items: WalletActivity[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onReceipt?: (id: string) => void;
}

function StatusChip({ status }: { status: WalletActivity['status'] }) {
  const styles: Record<WalletActivity['status'], string> = {
    pending: 'bg-amber-500/15 text-amber-600',
    processing: 'bg-sky-500/15 text-sky-600',
    success: 'bg-emerald-500/15 text-emerald-600',
    completed: 'bg-emerald-500/15 text-emerald-600',
    failed: 'bg-destructive/10 text-destructive',
  };
  return <span className={cn('rounded-full px-2 py-1 text-[10px] font-black uppercase tracking-widest', styles[status])}>{status}</span>;
}

export function WalletActivityList({ items, loading = false, error = null, onRetry, onReceipt }: WalletActivityListProps) {
  const { t } = useTranslation();

  if (loading) {
    return (
      <div className="space-y-2" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-2xl bg-secondary" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-destructive/40 p-4" role="alert">
        <p className="text-sm text-muted-foreground">{error}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-3 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white">
            {t('pay_sheet_try_again')}
          </button>
        )}
      </div>
    );
  }

  if (items.length === 0) {
    return <p className="rounded-2xl bg-secondary/50 p-6 text-center text-sm text-muted-foreground">{t('pay_sheet_empty')}</p>;
  }

  return (
    <section aria-label={t('pay_sheet_activity')}>
      <h2 className="mb-2 text-xs font-black uppercase tracking-[0.24em] text-muted-foreground">{t('pay_sheet_activity')}</h2>
      <ul className="divide-y divide-border rounded-2xl border border-border">
        {items.map((tx) => (
          <li key={tx.id}>
            <button
              type="button"
              onClick={() => onReceipt?.(tx.id)}
              className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-secondary/50"
              aria-label={`${tx.title} — ${t('pay_sheet_view_receipt')}`}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{tx.title}</p>
                {tx.subtitle && <p className="truncate text-xs text-muted-foreground">{tx.subtitle}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className={cn('text-sm font-black', tx.credit ? 'text-emerald-600' : 'text-foreground')}>
                  {tx.credit ? '+' : '−'}{Math.round(tx.amountMinor).toLocaleString('en-US')}
                </span>
                <StatusChip status={tx.status} />
              </div>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
