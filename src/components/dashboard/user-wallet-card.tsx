'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, CreditCard, Eye, EyeOff, Plus, Send, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { formatXafWhole, usdDisplay, type FxRateRow } from '@/lib/money';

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
    const dur = 650;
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

export function UserWalletCard({ balanceMinor, lastTx, kycStatus, loading, error, onRetry }: Props) {
  const { t } = useTranslation();
  const [hidden, setHidden] = useState(false);
  const [currency, setCurrency] = useState<'XAF' | 'USD'>('XAF');
  const [rates, setRates] = useState<FxRateRow[] | null>(null);
  const shown = useCountUp(Math.floor(balanceMinor), !loading && !error);

  useEffect(() => {
    try {
      setHidden(localStorage.getItem('ey-balance-hidden') === '1');
      if (localStorage.getItem('ey-currency') === 'USD') setCurrency('USD');
    } catch {}
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/fx/rates', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!cancelled && Array.isArray(j?.rates)) setRates(j.rates);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleHidden = () => {
    setHidden((v) => {
      const next = !v;
      try {
        localStorage.setItem('ey-balance-hidden', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const toggleCurrency = () => {
    setCurrency((c) => {
      const next = c === 'XAF' ? 'USD' : 'XAF';
      try {
        localStorage.setItem('ey-currency', next);
      } catch {}
      return next;
    });
  };

  if (loading) {
    return (
      <div className="overflow-hidden rounded-[1.75rem] border border-border/60" aria-busy="true">
        <div className="h-52 animate-pulse bg-secondary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-[1.75rem] border border-border/60 bg-card p-6 text-center" role="alert">
        <p className="text-sm font-bold text-foreground">{error}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-3 h-10 rounded-xl bg-brand px-5 text-xs font-black uppercase tracking-widest text-white">
            Retry
          </button>
        )}
      </div>
    );
  }

  const usd = usdDisplay(shown, rates);
  const display = currency === 'USD' && usd !== null ? usd.text : formatXafWhole(shown);
  const isVerified = kycStatus === 'approved';

  return (
    <section
      aria-label={t('wallet_available')}
      className="relative overflow-hidden rounded-[1.85rem] border border-white/15 bg-gradient-to-br from-[#141418] via-[#261115] to-[#8f1119] p-5 text-white shadow-[0_20px_45px_-15px_rgba(185,28,28,0.45)] sm:p-6"
    >
      {/* Subtle metallic card sheen */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-14 size-48 rounded-full bg-rose-500/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(125deg,rgba(255,255,255,0.12)_0%,transparent_48%)]" />

      <div className="relative space-y-5">
        {/* Card Header: EatPay Brand + Verification Chip + Currency/Eye Controls */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-8 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
              <CreditCard className="size-4 text-white" />
            </span>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.2em] text-white/90">EatPay Virtual</p>
              <p className="font-mono text-[11px] tracking-widest text-white/60">•••• •••• •••• 4829</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              href={isVerified ? '/profile/wallet' : '/profile/verify'}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white backdrop-blur"
            >
              {isVerified ? (
                <>
                  <ShieldCheck className="size-3 text-emerald-300" /> Verified
                </>
              ) : (
                <>
                  <ShieldAlert className="size-3 text-amber-300" /> Unverified
                </>
              )}
            </Link>

            {usd !== null && (
              <button
                type="button"
                onClick={toggleCurrency}
                className="h-8 rounded-lg bg-white/15 px-2.5 text-[11px] font-black tracking-wider text-white backdrop-blur transition-transform active:scale-95"
              >
                {currency}
              </button>
            )}

            <button
              type="button"
              onClick={toggleHidden}
              aria-label={hidden ? 'Show balance' : 'Hide balance'}
              className="flex size-8 items-center justify-center rounded-lg bg-white/15 text-white backdrop-blur transition-transform active:scale-95"
            >
              {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        {/* Main Balance */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-white/65">{t('wallet_available')}</p>
          <p className="mt-1 truncate text-3xl font-black tracking-tight tabular-nums sm:text-4xl" aria-live="polite">
            {hidden ? '••••••••' : display}
          </p>
        </div>

        {/* Single-line Quick Actions */}
        <div className="grid grid-cols-3 gap-2">
          <Link
            href="/profile/wallet"
            prefetch={false}
            className="flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-2 text-xs font-extrabold text-slate-950 shadow-sm transition-transform active:scale-95"
          >
            <Plus className="size-3.5 shrink-0" />
            <span>Deposit</span>
          </Link>
          <Link
            href="/profile/wallet/send"
            prefetch={false}
            className="flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white/15 px-2 text-xs font-extrabold text-white backdrop-blur transition-transform active:scale-95"
          >
            <Send className="size-3.5 shrink-0" />
            <span>Transfer</span>
          </Link>
          <Link
            href="/profile/wallet?tab=withdraw"
            prefetch={false}
            className="flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white/15 px-2 text-xs font-extrabold text-white backdrop-blur transition-transform active:scale-95"
          >
            <ArrowUpRight className="size-3.5 shrink-0" />
            <span>Withdraw</span>
          </Link>
        </div>

        {/* Last Transaction Footer Strip */}
        <div className="flex items-center justify-between gap-2 border-t border-white/15 pt-3 text-xs">
          {lastTx ? (
            <div className="flex min-w-0 items-center gap-2 text-white/85">
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-white/15">
                {lastTx.credit ? <ArrowDownLeft className="size-3 text-emerald-300" /> : <ArrowUpRight className="size-3 text-rose-300" />}
              </span>
              <span className="truncate">
                Last: <strong className="tabular-nums">{lastTx.credit ? '+' : '-'}{Math.floor(lastTx.amountXaf).toLocaleString('en-US')} XAF</strong> · {lastTx.label}
              </span>
            </div>
          ) : (
            <span className="text-white/60">No recent wallet transactions</span>
          )}
          <Link href="/user/activity" className="shrink-0 text-[11px] font-extrabold text-white/90 hover:underline">
            History
          </Link>
        </div>
      </div>
    </section>
  );
}