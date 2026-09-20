'use client';

import * as React from 'react';
import { ArrowRight, CheckCircle2, Search, ShieldCheck, Smartphone, Sparkles, Wifi, Zap, X } from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/lib/i18n';
import { ESIM_PLANS, ESIM_PROVIDERS, ESIM_REGIONS, type EsimPlan, type EsimRegion } from '@/lib/catalog/esim-data';

const xaf = (n: number) => `${Math.round(n).toLocaleString('en-US')} XAF`;

const steps = [
  { icon: Search, title: 'esim_step1_title', desc: 'esim_step1_desc' },
  { icon: Zap, title: 'esim_step2_title', desc: 'esim_step2_desc' },
  { icon: Smartphone, title: 'esim_step3_title', desc: 'esim_step3_desc' },
] as const;

const FAQ_COUNT = 4;

function EsimCard({
  plan,
  onBuy,
}: {
  plan: EsimPlan;
  onBuy: (plan: EsimPlan) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="group relative flex flex-col rounded-3xl border border-border/70 bg-background p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-card">
      {plan.popular && (
        <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[10px] font-bold text-brand">
          <Sparkles className="size-3" aria-hidden="true" />
          {t('esim_badge_popular')}
        </span>
      )}
      <div className="flex items-center gap-3">
        <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-base font-extrabold text-brand">
          {plan.provider.charAt(0)}
        </span>
        <div className="leading-tight">
          <p className="text-sm font-bold text-foreground">{plan.provider}</p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Wifi className="size-3 text-brand" aria-hidden="true" />
            {plan.country}
          </p>
        </div>
      </div>

      <div className="mt-5 flex items-baseline gap-1.5">
        <span className="text-3xl font-bold tracking-tight text-foreground">
          {plan.dataGb >= 1 ? plan.dataGb : plan.dataGb * 1000}
        </span>
        <span className="text-sm font-semibold text-muted-foreground">
          {plan.dataGb >= 1 ? 'GB' : 'MB'}
        </span>
      </div>
      <p className="mt-1 text-xs font-medium text-muted-foreground">
        {plan.days} {t('esim_days')} · {plan.speed}
      </p>

      <div className="mt-5 border-t border-border/60 pt-4">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('esim_price_from')}</span>
          <span className="text-lg font-bold tracking-tight text-foreground">{xaf(plan.priceXaf)}</span>
        </div>
        <p className="mt-0.5 text-right text-[11px] text-muted-foreground">≈ ${plan.priceUsd}</p>
        <Button
          onClick={() => onBuy(plan)}
          className="mt-3 h-11 w-full rounded-2xl text-sm font-semibold shadow-card"
        >
          {t('esim_buy')}
          <ArrowRight className="ml-2 size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function EsimCatalog() {
  const { t } = useTranslation();
  const [query, setQuery] = React.useState('');
  const [provider, setProvider] = React.useState<string | null>(null);
  const [region, setRegion] = React.useState<EsimRegion | 'all'>('all');
  const [selected, setSelected] = React.useState<EsimPlan | null>(null);

  const plans = ESIM_PLANS.filter((p) => {
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q || p.provider.toLowerCase().includes(q) || p.country.toLowerCase().includes(q);
    const matchesProvider = !provider || p.provider === provider;
    const matchesRegion = region === 'all' || p.region === region;
    return matchesQuery && matchesProvider && matchesRegion;
  });

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-10 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm font-semibold text-amber-800 dark:text-amber-200">
        {t('esim_demo_note')} — {t('esim_demo_desc')}
      </div>

      <div className="mt-10 max-w-3xl">
        <p className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-brand">
          <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
          {t('esim_eyebrow')}
        </p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          {t('esim_h')} <span className="text-gradient-brand">{t('esim_h_accent')}</span>
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t('esim_sub')}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {['esim_check_1', 'esim_check_2', 'esim_check_3'].map((k) => (
            <span
              key={k}
              className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1.5 text-xs font-semibold text-success"
            >
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              {t(k)}
            </span>
          ))}
        </div>
      </div>

      <div className="sticky top-16 z-30 mt-10 rounded-3xl border border-border/70 bg-background/90 p-3 shadow-card backdrop-blur-xl">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-11 min-w-[220px] flex-1 items-center gap-2 rounded-2xl border border-border bg-muted/30 px-3.5">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('esim_search_ph')}
              aria-label={t('esim_search_ph')}
              className="w-full bg-transparent text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value as EsimRegion | 'all')}
            aria-label="Region"
            className="h-11 cursor-pointer rounded-2xl border border-border bg-muted/30 px-3 text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <option value="all">{t('esim_region_all')}</option>
            {(Object.keys(ESIM_REGIONS) as EsimRegion[]).map((r) => (
              <option key={r} value={r}>
                {ESIM_REGIONS[r]}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setProvider(null)}
            aria-pressed={provider === null}
            className={cn(
              'inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
              provider === null ? 'bg-brand text-brand-fg shadow-card' : 'bg-muted/40 text-muted-foreground hover:text-foreground',
            )}
          >
            {t('esim_provider_all')}
          </button>
          {ESIM_PROVIDERS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setProvider(provider === p ? null : p)}
              aria-pressed={provider === p}
              className={cn(
                'inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                provider === p ? 'bg-brand text-brand-fg shadow-card' : 'bg-muted/40 text-muted-foreground hover:text-foreground',
              )}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => (
          <EsimCard key={plan.id} plan={plan} onBuy={setSelected} />
        ))}
      </div>

      {plans.length === 0 && (
        <p className="mt-10 text-center text-sm text-muted-foreground">{t('esim_none')}</p>
      )}

      <div className="mt-20 grid gap-8 rounded-[2rem] border border-border/60 bg-surface p-8 sm:p-10 lg:grid-cols-2">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-brand">
            {t('esim_how_eyebrow')}
          </p>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {t('esim_how_h')}
          </h2>
          <div className="mt-6 flex flex-col gap-3">
            {steps.map(({ icon: Icon, title, desc }, i) => (
              <div key={title} className="flex items-start gap-4 rounded-2xl border border-border/60 bg-background p-4">
                <span className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <Icon className="size-4" aria-hidden="true" />
                  <span className="absolute -right-1.5 -top-1.5 inline-flex size-5 items-center justify-center rounded-lg bg-brand-gradient text-[10px] font-extrabold text-white">
                    {i + 1}
                  </span>
                </span>
                <div>
                  <p className="text-sm font-bold text-foreground">{t(title)}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t(desc)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-brand">
            {t('esim_faq_eyebrow')}
          </p>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {t('esim_faq_h')}
          </h2>
          <Accordion type="single" collapsible className="mt-4 w-full">
            {Array.from({ length: FAQ_COUNT }).map((_, i) => (
              <AccordionItem
                key={i}
                value={`q-${i}`}
                className="border-b border-border/60 last:border-0 [&[data-state=open]]:mb-0"
              >
                <AccordionTrigger className="py-4 text-sm font-bold text-foreground hover:no-underline [&>svg]:text-brand">
                  {t(`esim_faq_q_${i}`)}
                </AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                  {t(`esim_faq_a_${i}`)}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>

      {selected && (
        <div className="fixed bottom-6 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl border border-border bg-background/95 p-4 shadow-pop backdrop-blur-xl">
          <ShieldCheck className="size-5 shrink-0 text-brand" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-foreground">
              {selected.provider} · {selected.country}
            </p>
            <p className="text-xs text-muted-foreground">{t('esim_demo_picked')}</p>
          </div>
          <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-semibold">
            {xaf(selected.priceXaf)}
          </Button>
          <button
            type="button"
            onClick={() => setSelected(null)}
            aria-label={t('esim_close')}
            className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export default EsimCatalog;