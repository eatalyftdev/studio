'use client';

import * as React from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Bus,
  Gift,
  Plane,
  Send,
  Sparkles,
  TrendingUp,
  CheckCircle2,
} from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { Button } from '@/components/ui/button';

const quickActions = [
  { icon: Send, label: 'Send' },
  { icon: Gift, label: 'Gifts' },
  { icon: Plane, label: 'Travel' },
  { icon: Bus, label: 'Bus' },
] as const;

const activity = [
  { icon: Send, text: '', amount: '-18 500 XAF' },
  { icon: Gift, text: '', amount: '+25 000 XAF' },
  { icon: Bus, text: '', amount: '-4 200 XAF' },
] as const;

export function HeroSection() {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [heroAppImage, setHeroAppImage] = React.useState<string>('');

  React.useEffect(() => {
    fetch('/api/public/service-media', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const url = d?.media?.heroAppImage;
        if (typeof url === 'string' && url.trim()) setHeroAppImage(url.trim());
      })
      .catch(() => {});
  }, []);

  const stag = (i: number) => ({
    initial: reduced ? { opacity: 0 } : { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.5, delay: 0.08 * i, ease: 'easeOut' as const },
  });

  return (
    <section
      id="home"
      className="relative overflow-hidden pb-20 pt-10 sm:pb-28 sm:pt-16 lg:pb-32 lg:pt-20"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src="/images/hero-bus-drive.jpg"
          alt=""
          className="h-full w-full object-cover object-center opacity-20 mix-blend-multiply dark:opacity-15 dark:mix-blend-luminosity"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-background/85 via-background/70 to-background" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(236,19,19,0.14),transparent_60%)]" />
      </div>
      <motion.div
        aria-hidden="true"
        animate={reduced ? undefined : { scale: [1, 1.06, 1], opacity: [0.65, 0.85, 0.65] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute inset-0 bg-brand-radial blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mask-fade-b opacity-[0.35] [background-image:linear-gradient(to_right,hsl(var(--border)_0.5)_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--border)_0.5)_1px,transparent_1px)] [background-size:56px_56px]"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 sm:px-6 lg:grid-cols-2 lg:gap-10 lg:px-8">
        <div className="flex flex-col items-start gap-6">
          <motion.span
            {...stag(0)}
            className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/80 px-4 py-2 text-xs font-semibold text-foreground shadow-sm"
          >
            <Sparkles className="size-3.5 text-brand" aria-hidden="true" />
            {t('hero_badge')}
          </motion.span>

          <motion.h1
            {...stag(1)}
            className="text-4xl font-bold leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:text-[3.5rem]"
          >
            {t('hero_title_1')}
            <br />
            <span className="text-gradient-brand">{t('hero_title_2')}</span>
          </motion.h1>

          <motion.p
            {...stag(2)}
            className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg"
          >
            {t('hero_desc')}
          </motion.p>

          <motion.div {...stag(3)} className="flex flex-wrap items-center gap-3">
            <Button
              asChild
              className="h-14 rounded-2xl bg-brand-gradient px-8 text-base font-bold text-white shadow-glow-brand transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <Link href="/user/signup">
                {t('get_started')}
                <ArrowRight className="ml-2 size-5" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              variant="outline"
              asChild
              className="h-12 rounded-2xl border-border/70 bg-background/60 px-6 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              <Link href="#services">{t('hero_cta_secondary')}</Link>
            </Button>
          </motion.div>

          <motion.div {...stag(4)} className="flex items-center gap-3">
            <div className="flex -space-x-2" aria-hidden="true">
              {['SL', 'YK', 'MB'].map((ini, i) => (
                <span
                  key={ini}
                  className={[
                    'inline-flex size-9 items-center justify-center rounded-full border-2 border-background text-[10px] font-bold',
                    i === 0
                      ? 'bg-brand-soft text-brand'
                      : i === 1
                        ? 'bg-info-soft text-info'
                        : 'bg-success-soft text-success',
                  ].join(' ')}
                >
                  {ini}
                </span>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{t('hero_trust')}</p>
          </motion.div>
        </div>

        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 40, rotateY: 8 }}
          animate={{ opacity: 1, y: 0, rotateY: 0 }}
          transition={{ duration: 0.65, ease: 'easeOut' }}
          className="relative mx-auto w-full max-w-[400px]"
        >
          <div
            aria-hidden="true"
            className="absolute -inset-6 rounded-[3rem] bg-brand-glow opacity-40 blur-3xl"
          />

          {heroAppImage ? (
            <div className="relative overflow-hidden rounded-[2.5rem] border border-border/80 bg-surface p-2 shadow-pop">
              <img
                src={heroAppImage}
                alt="EataLyft Mobile App"
                className="h-auto w-full rounded-[2rem] object-cover"
              />
            </div>
          ) : (
            <div className="relative rounded-[2.5rem] border border-border/80 bg-gradient-to-b from-surface to-surface-elevated p-3 shadow-pop">
              <div className="rounded-[2rem] bg-background p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex size-9 items-center justify-center rounded-xl bg-brand-gradient text-sm font-extrabold text-white shadow-glow-brand">
                      E
                    </span>
                    <div className="leading-tight">
                      <p className="text-sm font-bold text-foreground">{t('hero_card_title')}</p>
                      <p className="text-[11px] text-muted-foreground">{t('hero_card_sub')}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-[10px] font-bold text-success">
                    <span className="size-1.5 rounded-full bg-success animate-pulse" />
                    {t('hero_card_live')}
                  </span>
                </div>

                <p className="mt-6 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                  {t('hero_card_balance')}
                </p>
                <p className="mt-1 flex items-baseline gap-1.5 text-3xl font-bold tracking-tight text-foreground">
                  245 000 <span className="text-base font-semibold text-muted-foreground">XAF</span>
                </p>

                <div className="mt-5 grid grid-cols-4 gap-2">
                  {quickActions.map(({ icon: Icon, label }, i) => (
                    <motion.div
                      key={i}
                      whileHover={reduced ? undefined : { y: -3, scale: 1.03 }}
                      className="flex flex-col items-center gap-1.5 rounded-2xl border border-border/60 bg-muted/30 py-3"
                    >
                      <span className="inline-flex size-8 items-center justify-center rounded-xl bg-brand-soft text-brand">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="text-[10px] font-bold text-muted-foreground">{label}</span>
                    </motion.div>
                  ))}
                </div>

                <div className="mt-4 space-y-2">
                  {activity.map(({ icon: Icon, amount }, i) => (
                    <motion.div
                      key={i}
                      initial={reduced ? undefined : { opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.35 + i * 0.1 }}
                      className="flex items-center justify-between rounded-2xl border border-border/50 bg-muted/20 px-3.5 py-2.5"
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                        <span className="inline-flex size-6 items-center justify-center rounded-lg bg-brand-soft/70 text-brand">
                          <Icon className="size-3.5" aria-hidden="true" />
                        </span>
                        {t(`hero_activity_${i}`)}
                      </span>
                      <span
                        className={[
                          'text-xs font-bold',
                          amount.startsWith('+') ? 'text-success' : 'text-foreground',
                        ].join(' ')}
                      >
                        {amount}
                      </span>
                    </motion.div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <motion.div
            animate={reduced ? undefined : { y: [0, -8, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -left-10 top-16 hidden rounded-2xl border border-border/70 bg-background/95 p-3 shadow-card backdrop-blur sm:block"
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-8 items-center justify-center rounded-xl bg-success-soft text-success">
                <TrendingUp className="size-4" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <p className="text-xs font-bold text-foreground">USD to XAF</p>
                <p className="text-[11px] text-success">624.5</p>
              </div>
            </div>
          </motion.div>

          <motion.div
            animate={reduced ? undefined : { y: [0, 8, 0] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}
            className="absolute -right-8 bottom-14 hidden rounded-2xl border border-border/70 bg-background/95 p-3 shadow-card backdrop-blur sm:block"
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-8 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <CheckCircle2 className="size-4" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <p className="text-xs font-bold text-foreground">{t('hero_transfer_ok')}</p>
                <p className="text-[11px] text-muted-foreground">18 {t('hero_transfer_sec')}</p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

export default HeroSection;