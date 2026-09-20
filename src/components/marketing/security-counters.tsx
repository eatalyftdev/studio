'use client';

import * as React from 'react';
import { useInView, useReducedMotion } from 'framer-motion';
import { EyeOff, Fingerprint, Lock } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { SectionHeading, Reveal } from '@/components/marketing/section-heading';

const stats = [
  { value: 2.4, decimals: 1, suffix: 'M', label: 'stat_users' },
  { value: 850, decimals: 0, suffix: 'K+', label: 'stat_transactions' },
  { value: 99.98, decimals: 2, suffix: '%', label: 'stat_uptime' },
  { value: 58, decimals: 0, suffix: '+', label: 'stat_cities' },
] as const;

const guards = [
  { icon: Lock, text: 'security_1' },
  { icon: Fingerprint, text: 'security_2' },
  { icon: EyeOff, text: 'security_3' },
] as const;

function Counter({ value, decimals, suffix }: { value: number; decimals: number; suffix: string }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });
  const reduced = useReducedMotion();
  const [display, setDisplay] = React.useState('0');

  React.useEffect(() => {
    if (!inView) return;
    const format = (v: number) =>
      v.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    if (reduced) {
      setDisplay(format(value));
      return;
    }
    const duration = 1300;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(format(value * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value, decimals, reduced]);

  return (
    <span ref={ref}>
      {display}
      {suffix}
    </span>
  );
}

export function SecurityCounters() {
  const { t } = useTranslation();

  return (
    <section className="relative border-t border-border/50 bg-surface/40 py-20 sm:py-28">
      <div className="mx-auto grid max-w-7xl items-start gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
        <div>
          <SectionHeading
            align="left"
            eyebrow={t('sec_security')}
            title={t('security_h')}
            titleAccent={t('security_h_accent')}
            sub={t('security_sub')}
            className="mb-8"
          />
          <div className="flex flex-col gap-3">
            {guards.map(({ icon: Icon, text }, i) => (
              <Reveal key={text} delay={0.05 * i}>
                <span className="inline-flex items-center gap-3 rounded-2xl border border-border/60 bg-background p-4 text-sm font-medium text-foreground">
                  <span className="inline-flex size-10 items-center justify-center rounded-xl bg-success-soft text-success">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  {t(text)}
                </span>
              </Reveal>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {stats.map(({ value, decimals, suffix, label }, i) => (
            <Reveal key={label} delay={0.06 * i}>
              <div className="flex h-full flex-col justify-between gap-6 rounded-[1.75rem] border border-border/70 bg-background p-6 shadow-sm">
                <p className="text-4xl font-bold tracking-tight text-gradient-brand">
                  <Counter value={value} decimals={decimals} suffix={suffix} />
                </p>
                <p className="text-sm font-semibold text-muted-foreground">{t(label)}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export default SecurityCounters;