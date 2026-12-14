'use client';

/**
 * EataLyft marketing rate calculator — now live (Phase 4).
 *
 * Prices XAF → foreign currency using the engine's current rates via the
 * currency context (/api/fx/rates). Falls back to the last-known static
 * trio when the board is unreachable so the section never renders empty.
 */
import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowDown, ArrowRight, BadgeCheck, ChevronDown, ShieldCheck, Zap } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { useCurrency } from '@/lib/currency';
import { cn } from '@/lib/utils';
import { SectionHeading, Reveal } from '@/components/marketing/section-heading';

/** Offline fallback (XAF → CODE), replaced by live rates when available. */
const FALLBACK_RATES: Record<string, { rate: number; symbol: string; decimals: number }> = {
  USD: { rate: 0.0016, symbol: '$', decimals: 2 },
  EUR: { rate: 0.0015, symbol: '€', decimals: 2 },
  NGN: { rate: 2.4, symbol: '₦', decimals: 2 },
};

const bullets = [
  { icon: Zap, text: 'calc_bullet_1' },
  { icon: ShieldCheck, text: 'calc_bullet_2' },
  { icon: BadgeCheck, text: 'calc_bullet_3' },
] as const;

function fieldClasses(error = false) {
  return cn(
    'h-12 w-full rounded-2xl border bg-background px-4 text-sm font-medium text-foreground',
    'placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
    error ? 'border-error' : 'border-border',
  );
}

export function RateCalculator() {
  const { t } = useTranslation();
  const { currencies, rates, loading } = useCurrency();
  const reduced = useReducedMotion();
  const [amount, setAmount] = React.useState(25000);
  const [currency, setCurrency] = React.useState<string>('USD');
  const [feeRate, setFeeRate] = React.useState(0.025);
  const [minimumFeeXaf, setMinimumFeeXaf] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    fetch('/api/app-config?app=user&role=public', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        const pricing = payload?.configs?.fx_pricing;
        if (!active || !pricing) return;
        const configuredRate = Number(pricing.serviceFeeRate);
        const configuredMinimum = Number(pricing.minimumFeeXaf);
        if (Number.isFinite(configuredRate)) setFeeRate(Math.max(0, Math.min(0.25, configuredRate)));
        if (Number.isFinite(configuredMinimum)) setMinimumFeeXaf(Math.max(0, configuredMinimum));
      })
      .catch(() => { /* Retain the fallback fee when configuration is unavailable. */ });
    return () => { active = false; };
  }, []);

  // Live options: every catalog currency with a current XAF→CODE rate.
  const options = React.useMemo(() => {
    const live = currencies
      .filter((c) => c.code !== 'XAF' && rates[`XAF-${c.code}`] > 0)
      .map((c) => ({
        code: c.code,
        rate: rates[`XAF-${c.code}`],
        symbol: c.symbol,
        decimals: c.decimalPlaces,
      }));
    if (live.length > 0) return live;
    return Object.entries(FALLBACK_RATES).map(([code, f]) => ({ code, ...f }));
  }, [currencies, rates]);

  const live = options.some((o) => rates[`XAF-${o.code}`] > 0);
  const cur = options.find((c) => c.code === currency) ?? options[0];

  React.useEffect(() => {
    if (!options.some((o) => o.code === currency) && options.length > 0) {
      setCurrency(options[0].code);
    }
  }, [options, currency]);

  const amountMinor = Math.max(0, Math.round(amount));
  const feeMinor = Math.max(Math.round(amountMinor * feeRate), minimumFeeXaf);
  const netMinor = Math.max(0, amountMinor - feeMinor);
  const receivedMajor = cur ? netMinor * cur.rate : 0;

  const display = (value: number, max: number, min: number) =>
    value.toLocaleString('en-US', { maximumFractionDigits: max, minimumFractionDigits: min });

  return (
    <section className="py-20 sm:py-28">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
        <div>
          <SectionHeading
            align="left"
            eyebrow={t('sec_calc')}
            title={t('calc_h')}
            titleAccent={t('calc_h_accent')}
            sub={t('calc_sub')}
            className="mb-8"
          />
          <div className="flex flex-col gap-3">
            {bullets.map(({ icon: Icon, text }) => (
              <Reveal key={text} delay={0.05}>
                <span className="inline-flex items-center gap-3 rounded-2xl border border-border/60 bg-surface p-3.5 text-sm font-medium text-foreground">
                  <span className="inline-flex size-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  {t(text)}
                </span>
              </Reveal>
            ))}
          </div>
        </div>

        <Reveal delay={0.1}>
          <div className="rounded-[2rem] border border-border/70 bg-surface p-6 shadow-pop sm:p-8">
            <div className="mb-4 flex items-center gap-2">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider',
                  live ? 'bg-green-500/10 text-green-600 dark:text-green-400' : 'bg-muted text-muted-foreground',
                )}
              >
                <span className={cn('size-1.5 rounded-full', live ? 'bg-green-500' : 'bg-muted-foreground')} aria-hidden="true" />
                {loading ? '···' : live ? t('calc_live') : t('calc_estimate')}
              </span>
            </div>

            <div>
              <label
                htmlFor="calc-amount"
                className="mb-2 block text-xs font-bold uppercase tracking-widest text-muted-foreground"
              >
                {t('calc_amount')}
              </label>
              <div className="relative">
                <input
                  id="calc-amount"
                  type="number"
                  inputMode="numeric"
                  min={100}
                  step={100}
                  value={amount}
                  onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
                  className={cn(fieldClasses(), 'pr-20 text-lg font-bold [appearance:textfield]')}
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground">
                  XAF
                </span>
              </div>
            </div>

            <div className="my-4 flex justify-center">
              <span className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-background text-brand shadow-sm">
                <ArrowDown className="size-4" aria-hidden="true" />
              </span>
            </div>

            <div>
              <label
                htmlFor="calc-currency"
                className="mb-2 block text-xs font-bold uppercase tracking-widest text-muted-foreground"
              >
                {t('calc_receive')}
              </label>
              <div className="relative">
                <select
                  id="calc-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className={cn(
                    fieldClasses(),
                    'cursor-pointer appearance-none pr-10',
                    'focus-visible:ring-2 focus-visible:ring-brand',
                  )}
                >
                  {options.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
            </div>

            {cur && (
              <div className="mt-6 space-y-2.5 rounded-2xl border border-border/60 bg-background p-5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t('calc_rate')}</span>
                  <span className="font-semibold text-foreground">
                    1 {cur.code} ≈ {Math.round(1 / cur.rate).toLocaleString('en-US')} XAF
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">EataLyft service fee</span>
                  <span className="font-semibold text-foreground">
                    {display(feeMinor, 0, 0)} XAF ({(feeRate * 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%)
                  </span>
                </div>
                <div className="my-1 h-px bg-border" />
                <div className="flex items-center justify-between">
                  <span className="font-bold text-foreground">{t('calc_total')}</span>
                  <motion.span
                    key={`${receivedMajor.toFixed(4)}-${cur.code}`}
                    initial={reduced ? undefined : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="text-lg font-bold tracking-tight text-brand"
                  >
                    {cur.symbol}
                    {display(receivedMajor, cur.decimals, cur.decimals)}{' '}
                    {cur.code}
                  </motion.span>
                </div>
              </div>
            )}

            <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
              <ArrowRight className="size-3.5 shrink-0 text-brand" aria-hidden="true" />
              {t('calc_disclaimer')}
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export default RateCalculator;
