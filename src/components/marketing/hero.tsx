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
import HeroDualPhoneMockup from '@/components/landing/HeroDualPhoneMockup';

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
  const [heroScreens, setHeroScreens] = React.useState<Array<{ url: string; label?: string }>>([]);

  React.useEffect(() => {
    fetch('/api/public/service-media', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const url = d?.media?.heroAppImage;
        if (typeof url === 'string' && url.trim()) setHeroAppImage(url.trim());
        const screens = d?.heroMedia?.screens;
        if (Array.isArray(screens)) {
          setHeroScreens(
            screens
              .filter((s: { url?: unknown }) => typeof s?.url === 'string' && s.url.trim())
              .slice(0, 4),
          );
        }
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
          className="h-full w-full object-cover object-center opacity-[0.24] mix-blend-multiply dark:opacity-[0.19] dark:mix-blend-luminosity"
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

        <HeroDualPhoneMockup />
      </div>

      <HeroShowcase screens={heroScreens} reduced={reduced} title={t('hero_card_title')} live={t('hero_card_live')} />
    </section>
  );
}

// ── 4-screen showcase (recovered from the pre-dualphone hero; frames are
// backed by Firestore settings/hero_media when an admin uploads screens) ──

interface ShowcaseScreen {
  label: string;
  heading: string;
  amount: string;
  rows: Array<{ icon: typeof Send; text: string; amount: string; positive?: boolean }>;
}

const SHOWCASE_SCREENS: ShowcaseScreen[] = [
  {
    label: 'Wallet',
    heading: '245 000',
    amount: 'XAF',
    rows: [
      { icon: Send, text: 'Send money', amount: '-18 500 XAF' },
      { icon: Gift, text: 'Gift received', amount: '+25 000 XAF', positive: true },
      { icon: Bus, text: 'Bus ticket', amount: '-4 200 XAF' },
    ],
  },
  {
    label: 'FX Convert',
    heading: '624.5',
    amount: 'USD → XAF',
    rows: [
      { icon: TrendingUp, text: 'Converted $100', amount: '+62 450 XAF', positive: true },
      { icon: Send, text: 'Sent to Douala', amount: '-30 000 XAF' },
      { icon: Gift, text: 'Gift received', amount: '+25 000 XAF', positive: true },
    ],
  },
  {
    label: 'Bill Payments',
    heading: '3 bills',
    amount: 'paid this month',
    rows: [
      { icon: CheckCircle2, text: 'ENEO electricity', amount: 'Paid', positive: true },
      { icon: CheckCircle2, text: 'CAMWATER', amount: 'Paid', positive: true },
      { icon: CheckCircle2, text: 'Canal+ subscription', amount: 'Paid', positive: true },
    ],
  },
  {
    label: 'Gift Cards',
    heading: '+25 000',
    amount: 'XAF credited',
    rows: [
      { icon: Gift, text: 'Amazon USD 25', amount: 'Redeemed', positive: true },
      { icon: Gift, text: 'Steam USD 10', amount: 'Redeemed', positive: true },
      { icon: Sparkles, text: 'Apple USD 15', amount: 'Pending review' },
    ],
  },
];

function HeroShowcase({
  screens,
  reduced,
  title,
  live,
}: {
  screens: Array<{ url: string; label?: string }>;
  reduced: boolean | null;
  title: string;
  live: string;
}) {
  return (
    <div className="relative mx-auto mt-16 grid max-w-7xl grid-cols-2 gap-4 px-4 sm:px-6 lg:grid-cols-4 lg:gap-6 lg:px-8">
      {SHOWCASE_SCREENS.map((screen, i) => {
        const uploaded = screens[i];
        return (
          <motion.figure
            key={screen.label}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 32 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-64px' }}
            transition={{ duration: 0.55, delay: 0.08 * i, ease: 'easeOut' }}
          >
            <div className="relative overflow-hidden rounded-[2rem] border border-border/80 bg-surface p-2 shadow-pop">
              {uploaded ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={uploaded.url}
                  alt={uploaded.label || screen.label}
                  className="aspect-[9/16] h-auto w-full rounded-[1.6rem] object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="rounded-[1.6rem] bg-background p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex size-7 items-center justify-center rounded-lg bg-brand-gradient text-xs font-extrabold text-white shadow-glow-brand">
                        E
                      </span>
                      <span className="text-[11px] font-bold text-foreground">{title}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[9px] font-bold text-success">
                      <span className="size-1.5 animate-pulse rounded-full bg-success" />
                      {live}
                    </span>
                  </div>
                  <p className="mt-4 text-xl font-bold tracking-tight text-foreground">
                    {screen.heading} <span className="text-xs font-semibold text-muted-foreground">{screen.amount}</span>
                  </p>
                  <div className="mt-3 space-y-1.5">
                    {screen.rows.map(({ icon: Icon, text, amount, positive }) => (
                      <div
                        key={text}
                        className="flex items-center justify-between rounded-xl border border-border/50 bg-muted/20 px-2.5 py-2"
                      >
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-foreground">
                          <span className="inline-flex size-5 items-center justify-center rounded-md bg-brand-soft/70 text-brand">
                            <Icon className="size-3" aria-hidden="true" />
                          </span>
                          {text}
                        </span>
                        <span className={['text-[10px] font-bold', positive ? 'text-success' : 'text-foreground'].join(' ')}>
                          {amount}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <figcaption className="mt-3 text-center text-sm font-semibold text-foreground">
              {uploaded?.label || screen.label}
            </figcaption>
          </motion.figure>
        );
      })}
    </div>
  );
}

export default HeroSection;