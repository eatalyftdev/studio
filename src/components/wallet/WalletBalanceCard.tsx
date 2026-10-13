'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';

interface WalletBalanceCardProps {
  balanceMinor: number;
  pendingMinor?: number;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function formatXaf(minor: number): string {
  return `${Math.round(minor).toLocaleString('en-US')} XAF`;
}

export function WalletBalanceCard({ balanceMinor, pendingMinor = 0, loading = false, error = null, onRetry }: WalletBalanceCardProps) {
  const { t } = useTranslation();
  const [hidden, setHidden] = useState(false);

  if (loading) {
    return (
      <div className="rounded-3xl bg-foreground p-6 text-background" aria-busy="true" aria-label={t('pay_sheet_wallet_title')}>
        <div className="h-4 w-32 animate-pulse rounded bg-background/20" />
        <div className="mt-4 h-10 w-48 animate-pulse rounded bg-background/20" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-3xl border border-destructive/40 p-6" role="alert">
        <p className="text-sm text-muted-foreground">{error}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-3 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white">
            {t('pay_sheet_try_again')}
          </button>
        )}
      </div>
    );
  }

  return (
    <section className="rounded-3xl bg-foreground p-6 text-background" aria-label={t('pay_sheet_wallet_title')}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-black uppercase tracking-[0.24em] text-background/60">{t('pay_sheet_wallet_title')}</span>
        <button
          type="button"
          onClick={() => setHidden((v) => !v)}
          aria-label={hidden ? 'Show balance' : 'Hide balance'}
          aria-pressed={hidden}
          className="flex size-8 items-center justify-center rounded-full text-background/60 transition-colors hover:text-background"
        >
          {hidden ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      <p className="mt-3 text-4xl font-black tracking-tight" aria-live="polite">
        {hidden ? '••••••' : formatXaf(balanceMinor)}
      </p>
      <p className="mt-2 text-xs text-background/60">
        {t('pay_sheet_wallet_available')}: {hidden ? '••••' : formatXaf(balanceMinor)} · {t('pay_sheet_wallet_pending')}: {hidden ? '••••' : formatXaf(pendingMinor)}
      </p>
    </section>
  );
}
