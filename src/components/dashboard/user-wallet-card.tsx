'use client';

/**
 * Dashboard wallet card on the pack art (red + dark variant). Whole-XAF
 * balance (lib/money), eye toggle (remembered), XAF/USD display chip fed by
 * the live FX rates endpoint (hidden when unavailable — never a guess),
 * count-up on first load only, last-transaction line, KYC hint, skeleton /
 * error / offline states. Balances are never cached for offline.
 */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Plus, Send } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { formatXafWhole } from '@/lib/money';
import { cn } from '@/lib/utils';

export interface LastTx {
  amountXaf: number;
  credit: boolean;
  label: string;
  atMs: number;
}

interface Props {
  balanceMinor: number;
  lastTx?: LastTx | null;
  kycStatus?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  online?: boolean;
}

function useCountUp(target: number, active: boolean): number {
  const [value, setValue] = useState(target);
  const done = useRef(false);
  useEffect(() => {
    if (!active || done.current) return;
    done.current = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const dur = 700;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / dur);
      setValue(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, active]);
  return value;
}

export function UserWalletCard({ balanceMinor, lastTx, kycStatus, loading, error, onRetry, online = true }: Props) {
  const { t } = useTranslation();
  const [hidden, setHidden] = useState(false);
  const [currency, setCurrency] = useState<'XAF' | 'USD'>('XAF');
  const [usdPerXaf, setUsdPerXaf] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const shown = useCountUp(Math.floor(balanceMinor), !loading && !error);

  useEffect(() => {
    try {
      setHidden(localStorage.getItem('ey-balance-hidden') === '1');
      if (localStorage.getItem('ey-currency') === 'USD') setCurrency('USD');
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/fx/rates', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled || !j?.rates) return;
        const direct = j.rates.find((r: { base: string; quote: string }) => r.base === 'XAF' && r.quote === 'USD');
        if (direct) {
          setUsdPerXaf(Number(direct.rate));
          return;
        }
        const inverse = j.rates.find((r: { base: string; quote: string }) => r.base === 'USD' && r.quote === 'XAF');
        if (inverse && Number(inverse.rate) > 0) setUsdPerXaf(1 / Number(inverse.rate));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleHidden = () => {
    setHidden((v) => {
      try {
        localStorage.setItem('ey-balance-hidden', v ? '0' : '1');
      } catch { /* ignore */ }
      return !v;
    });
  };

  const toggleCurrency = () => {
    setCurrency((c) => {
      const next = c === 'XAF' ? 'USD' : 'XAF';
      try {
        localStorage.setItem('ey-currency', next);
      } catch { /* ignore */ }
      return next;
    });
  };

  const display =
    currency === 'USD' && usdPerXaf !== null ? `$${(shown * usdPerXaf).toFixed(2)}` : formatXafWhole(shown);

  if (loading) {
    return (
      <div className="overflow-hidden rounded-[1.75rem] border border-border/60" aria-busy="true" aria-label={t('wallet_available')}>
        <div className="h-44 animate-pulse bg-secondary" />
      </div>
    );
  }

  if (error || !online) {
    return (
      <div className="rounded-[1.75rem] border border-border/60 bg-card p-6 text-center" role="alert">
        <p className="text-sm font-bold text-foreground">{!online ? t('wallet_offline') : error}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-3 h-11 rounded-xl bg-brand px-5 text-xs font-black uppercase tracking-widest text-brand-fg">
            Retry
          </button>
        )}
      </div>
    );
  }

  const kycPending = kycStatus !== undefined && kycStatus !== 'approved';

  return (
    <section aria-label={t('wallet_available')} className="ey-card relative overflow-hidden rounded-[1.75rem] text-white shadow-xl">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/dashboard-assets/wallet/wallet-card-bg.svg" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/dashboard-assets/wallet/wallet-card-bg-dark.svg" alt="" aria-hidden className="absolute inset-0 hidden h-full w-full object-cover dark:block" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" aria-hidden />
      <div className="relative space-y-4 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.25em] text-white/70">{t('wallet_available')}</p>
            <p className="mt-1 truncate text-4xl font-black tracking-tight tabular-nums sm:text-5xl" aria-live="polite">
              {hidden ? '••••••' : display}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {usdPerXaf !== null && (
              <button
                type="button"
                onClick={toggleCurrency}
                aria-label="Switch currency"
                className="h-9 rounded-xl bg-white/15 px-3 text-[11px] font-black tracking-widest backdrop-blur-md transition-transform active:scale-95"
              >
                {currency}
              </button>
            )}
            <button
              type="button"
              onClick={toggleHidden}
              aria-label={hidden ? 'Show balance' : 'Hide balance'}
              aria-pressed={hidden}
              className="flex size-9 items-center justify-center rounded-xl bg-white/15 backdrop-blur-md transition-transform active:scale-95"
            >
              {hidden ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
            </button>
          </div>
        </div>

        <div className="flex gap-2">
          <Link
            href="/profile/wallet"
            prefetch={false}
            className="flex h-12 min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-white font-black text-[11px] uppercase tracking-[0.2em] text-red-700 no-underline transition-transform active:scale-[0.98]"
          >
            <Plus size={16} aria-hidden /> Top up
          </Link>
          <Link
            href="/profile/wallet/send"
            prefetch={false}
            className="flex h-12 min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-white/15 font-black text-[11px] uppercase tracking-[0.2em] text-white no-underline backdrop-blur-md transition-transform active:scale-[0.98]"
          >
            <Send size={16} aria-hidden /> Send
          </Link>
          <button
            type="button"
            onClick={() => setMore((v) => !v)}
            aria-expanded={more}
            className="h-12 min-h-[48px] rounded-2xl bg-white/15 px-4 text-[11px] font-black uppercase tracking-[0.2em] text-white backdrop-blur-md transition-transform active:scale-[0.98]"
          >
            More
          </button>
        </div>

        {more && (
          <nav aria-label="More wallet actions" className="grid grid-cols-3 gap-2">
            {[
              { label: 'Withdraw', href: '/profile/wallet' },
              { label: 'Gift card', href: '/gift-cards' },
              { label: 'History', href: '/profile/history' },
            ].map((a) => (
              <Link
                key={a.label}
                href={a.href}
                prefetch={false}
                className="flex h-11 items-center justify-center rounded-xl bg-white/10 text-[10px] font-black uppercase tracking-widest text-white no-underline backdrop-blur-md transition-transform active:scale-95"
              >
                {a.label}
              </Link>
            ))}
          </nav>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-white/15 pt-3 text-[11px]">
          {lastTx ? (
            <p className="truncate text-white/75">
              {t('wallet_last_tx')}: <strong className="tabular-nums">{lastTx.credit ? '+' : '−'}{Math.floor(lastTx.amountXaf).toLocaleString('en-US')}</strong> · {lastTx.label}
            </p>
          ) : (
            <p className="text-white/50">No recent activity</p>
          )}
        </div>
        {kycPending && <p className="text-[11px] font-bold text-amber-200">{t('wallet_kyc_hint')}</p>}
      </div>
    </section>
  );
}
