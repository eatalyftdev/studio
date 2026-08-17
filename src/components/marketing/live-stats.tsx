'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion, type Variants } from 'framer-motion';
import { RefreshCw, Inbox, WifiOff } from 'lucide-react';

type AppConfig = {
  configs?: {
    ride_config?: { base_fare?: number; per_km?: number; currency?: string };
    delivery_config?: { min_order?: number; delivery_fee_base?: number };
    support_contact?: { phone?: string; whatsapp?: string };
  };
};

type Status = 'loading' | 'error' | 'empty' | 'ready';

const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};

const row: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 100, damping: 20 },
  },
};

export function LiveStats() {
  const [status, setStatus] = useState<Status>('loading');
  const [config, setConfig] = useState<AppConfig['configs']>(undefined);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await fetch('/api/app-config', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: AppConfig = await res.json();
      const c = data.configs ?? {};
      if (!c.ride_config && !c.delivery_config && !c.support_contact) {
        setStatus('empty');
        return;
      }
      setConfig(c);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const currency = config?.ride_config?.currency ?? 'XAF';

  return (
    <section id="live" className="mx-auto max-w-[1400px] px-6 py-28 md:px-12">
      <div className="grid gap-12 md:grid-cols-12">
        <div className="md:col-span-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--mkt-accent)]">
            Live pricing
          </p>
          <h2 className="mt-5 text-4xl font-semibold leading-none tracking-tighter md:text-5xl">
            Real rates,
            <br />
            <span className="text-[var(--mkt-muted)]">straight from the app.</span>
          </h2>
          <p className="mt-6 max-w-[52ch] leading-relaxed text-[var(--mkt-muted)]">
            Fares and delivery fees are pulled live from EataLyft&apos;s public
            configuration — no placeholder numbers.
          </p>
        </div>

        <div className="md:col-span-7">
          {status === 'loading' && (
            <div className="space-y-8">
              <div className="flex items-end gap-10">
                <div>
                  <div className="skeleton h-3 w-24" />
                  <div className="skeleton mt-3 h-10 w-32" />
                </div>
                <div>
                  <div className="skeleton h-3 w-24" />
                  <div className="skeleton mt-3 h-10 w-32" />
                </div>
              </div>
              <div className="space-y-4 border-t border-[var(--mkt-line)] pt-8">
                <div className="skeleton h-4 w-3/4" />
                <div className="skeleton h-4 w-1/2" />
                <div className="skeleton h-4 w-2/3" />
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="rounded-2xl border border-[var(--mkt-line)] bg-[var(--mkt-surface)] p-8">
              <div className="flex items-center gap-3 text-[var(--mkt-accent)]">
                <WifiOff size={20} strokeWidth={1.75} />
                <p className="text-sm font-medium">Couldn&apos;t load live pricing</p>
              </div>
              <p className="mt-2 text-sm text-[var(--mkt-muted)]">
                The config endpoint didn&apos;t respond. Check your connection and retry.
              </p>
              <button
                onClick={() => void load()}
                className="mt-6 inline-flex items-center gap-2 rounded-full border border-[var(--mkt-line)] px-5 py-2.5 text-sm font-medium transition-colors hover:bg-white/5 active:scale-[0.98]"
              >
                <RefreshCw size={14} strokeWidth={1.75} />
                Retry
              </button>
            </div>
          )}

          {status === 'empty' && (
            <div className="rounded-2xl border border-dashed border-[var(--mkt-line)] p-10 text-center">
              <Inbox size={22} strokeWidth={1.5} className="mx-auto text-[var(--mkt-faint)]" />
              <p className="mt-3 text-sm font-medium">No live config published yet</p>
              <p className="mt-1 text-sm text-[var(--mkt-muted)]">
                Once the team publishes app configuration, real rates will appear here.
              </p>
            </div>
          )}

          {status === 'ready' && config && (
            <motion.div variants={stagger} initial="hidden" animate="show">
              <motion.div variants={row} className="flex flex-wrap items-end gap-x-14 gap-y-8">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--mkt-faint)]">
                    Base fare
                  </p>
                  <p className="mt-2 font-mono text-5xl font-semibold tracking-tight text-[var(--mkt-text)]">
                    {config.ride_config?.base_fare ?? '—'}
                    <span className="ml-2 text-lg text-[var(--mkt-accent)]">{currency}</span>
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--mkt-faint)]">
                    Per kilometre
                  </p>
                  <p className="mt-2 font-mono text-5xl font-semibold tracking-tight text-[var(--mkt-text)]">
                    {config.ride_config?.per_km ?? '—'}
                    <span className="ml-2 text-lg text-[var(--mkt-accent)]">{currency}</span>
                  </p>
                </div>
              </motion.div>

              <motion.div variants={row} className="mt-10 max-w-xl divide-y divide-[var(--mkt-line)] border-t border-[var(--mkt-line)]">
                <div className="flex items-center justify-between py-4">
                  <span className="text-sm text-[var(--mkt-muted)]">Delivery from</span>
                  <span className="font-mono text-sm">
                    {config.delivery_config?.delivery_fee_base ?? '—'} {currency}
                  </span>
                </div>
                <div className="flex items-center justify-between py-4">
                  <span className="text-sm text-[var(--mkt-muted)]">Minimum order</span>
                  <span className="font-mono text-sm">
                    {config.delivery_config?.min_order ?? '—'} {currency}
                  </span>
                </div>
                <div className="flex items-center justify-between py-4">
                  <span className="text-sm text-[var(--mkt-muted)]">Support</span>
                  <span className="font-mono text-sm text-[var(--mkt-text)]">
                    {config.support_contact?.phone ?? '—'}
                  </span>
                </div>
              </motion.div>
            </motion.div>
          )}
        </div>
      </div>
    </section>
  );
}
